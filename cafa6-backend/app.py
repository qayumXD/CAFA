import os
import uuid
import datetime
import math
import bcrypt
import json
from collections import Counter
from functools import wraps
from flask import Flask, request, jsonify
from flask_cors import CORS
from flask_jwt_extended import (
    JWTManager,
    create_access_token,
    jwt_required,
    get_jwt_identity,
    get_jwt,
    verify_jwt_in_request
)
from flask_mail import Mail, Message
from itsdangerous import URLSafeTimedSerializer, SignatureExpired, BadSignature
from pathlib import Path
from pymongo import MongoClient
from bson import ObjectId
from bson.errors import InvalidId
from dotenv import load_dotenv
from model import get_predictor, warm_up_in_background, numpy_fallback_predict, EXCLUDED_GO_IDS, GO_NAMES, ASPECT_MAP
import time

# None = per-ontology thresholds from validation (MF 0.30, BP 0.23, CC 0.31).
DEFAULT_CONFIDENCE_THRESHOLD = None
MAX_PREDICTED_TERMS = 500

GO_TERM_NAMES = {
    "GO:0007154": "cell communication",
    "GO:0023052": "signaling",
    "GO:0051716": "cellular response to stimulus",
    "GO:0010648": "negative regulation of cell communication",
    "GO:0023057": "negative regulation of signaling",
    "GO:0048583": "regulation of response to stimulus",
    "GO:0048585": "negative regulation of response to stimulus",
    "GO:0050794": "regulation of cellular process",
    "GO:0060255": "regulation of macromolecule metabolic process",
    "GO:0080090": "regulation of primary metabolic process",
    "GO:0044419": "interspecies interaction between organisms",
    "GO:0042221": "response to chemical",
    "GO:0140096": "catalysis by small molecule",
    "GO:0032501": "multicellular organismal process",
    "GO:0009892": "negative regulation of metabolic process",
    "GO:0009893": "positive regulation of metabolic process",
    "GO:0010646": "regulation of cell communication",
    "GO:0031667": "response to nutrient levels",
    "GO:0023051": "regulation of signaling",
    "GO:0048519": "negative regulation of biological process",
    "GO:0048522": "positive regulation of cellular process",
    "GO:0048518": "positive regulation of biological process",
    "GO:0065008": "regulation of biological quality",
    "GO:0019219": "regulation of nucleobase-containing compound metabolic process",
    "GO:0070887": "cellular response to chemical stimulus",
    "GO:0050789": "regulation of biological process",
    "GO:0005634": "nucleus",
    "GO:0005737": "cytoplasm",
    "GO:0005739": "mitochondrion",
    "GO:0005829": "cytosol",
    "GO:0016020": "membrane",
    "GO:0005886": "plasma membrane",
    "GO:0070062": "extracellular exosome",
    "GO:0005576": "extracellular region",
    "GO:0005833": "hemoglobin complex",
    "GO:0003677": "DNA binding",
    "GO:0003700": "DNA-binding transcription factor activity",
    "GO:0005515": "protein binding",
    "GO:0008270": "zinc ion binding",
    "GO:0046872": "metal ion binding",
    "GO:0005524": "ATP binding",
    "GO:0000166": "nucleotide binding",
    "GO:0004672": "protein kinase activity",
    "GO:0016740": "transferase activity",
    "GO:0003824": "catalytic activity",
    "GO:0020037": "heme binding",
    "GO:0019825": "oxygen binding",
    "GO:0015671": "oxygen transport",
    "GO:0004556": "alpha-amylase activity",
    "GO:0016787": "hydrolase activity",
    "GO:0030246": "carbohydrate binding",
    "GO:0005509": "calcium ion binding",
    "GO:0005975": "carbohydrate metabolic process",
}

# Generic root GO IDs to exclude from predictions
EXCLUDED_GO_IDS = {
    'GO:0005575',  # cellular_component
    'GO:0008150',  # biological_process
    'GO:0003674',  # molecular_function
    'GO:0044237',  # cellular metabolic process
    'GO:0009987',  # cellular process
}
# Load environment variables from this backend folder (not the process cwd)
BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / '.env', override=True)

app = Flask(__name__)

# Where the React app runs; used for CORS and for password-reset links.
FRONTEND_URL = os.getenv('FRONTEND_URL', 'http://localhost:5173').rstrip('/')
_cors_origins = {
    "http://localhost:5173", "http://localhost:5174", "http://localhost:5175",
    "http://127.0.0.1:5173", "http://127.0.0.1:5174", "http://127.0.0.1:5175",
    FRONTEND_URL,
}
_cors_origins.update(o.strip().rstrip('/') for o in os.getenv('CORS_ORIGINS', '').split(',') if o.strip())
CORS(app, resources={r"/*": {"origins": sorted(_cors_origins)}})

# Configuration
jwt_secret = os.getenv('JWT_SECRET_KEY')
app.config['JWT_SECRET_KEY'] = jwt_secret or os.urandom(32).hex()
if not jwt_secret:
    print("WARNING: JWT_SECRET_KEY is not set; login tokens expire on restart.")
# Flask-JWT-Extended defaults to 15 minutes, which logs users out mid-session.
app.config['JWT_ACCESS_TOKEN_EXPIRES'] = datetime.timedelta(
    hours=float(os.getenv('JWT_EXPIRES_HOURS', '12'))
)
jwt = JWTManager(app)

# Flask-Mail configuration
app.config['MAIL_SERVER'] = os.getenv('MAIL_SERVER')
app.config['MAIL_PORT'] = int(os.getenv('MAIL_PORT', 587))
app.config['MAIL_USE_TLS'] = os.getenv('MAIL_USE_TLS', 'True').lower() == 'true'
app.config['MAIL_USERNAME'] = os.getenv('MAIL_USERNAME')
app.config['MAIL_PASSWORD'] = os.getenv('MAIL_PASSWORD')
mail = Mail(app)

# Serializer for tokens
serializer = URLSafeTimedSerializer(app.config['JWT_SECRET_KEY'])

# MongoDB connection
MONGO_URI = os.getenv('MONGO_URI')

try:
    if not MONGO_URI:
        raise Exception("MONGO_URI environment variable is missing.")

    client_kwargs = {
        "ssl": True,
        "serverSelectionTimeoutMS": 5000,
        "connectTimeoutMS": 10000,
    }
    try:
        import certifi
        client_kwargs["tlsCAFile"] = certifi.where()
    except Exception:
        client_kwargs["tlsAllowInvalidCertificates"] = True

    client = MongoClient(MONGO_URI, **client_kwargs)
    # Check if we can connect
    client.server_info()
    db = client.get_default_database()
    users_collection = db['users']
    sequences_collection = db['protein_sequences']
    predictions_collection = db['predictions']
    print("Successfully connected to MongoDB Atlas!")
except Exception as e:
    print(f"MongoDB connection failed: {e}")
    try:
        print("Retrying connection with tlsAllowInvalidCertificates=True...")
        client = MongoClient(
            MONGO_URI,
            ssl=True,
            serverSelectionTimeoutMS=5000,
            connectTimeoutMS=10000,
            tlsAllowInvalidCertificates=True,
        )
        client.server_info()
        db = client.get_default_database()
        users_collection = db['users']
        sequences_collection = db['protein_sequences']
        predictions_collection = db['predictions']
        print("Successfully connected to MongoDB Atlas (relaxed TLS)!")
    except Exception as e2:
        print(f"MongoDB retry also failed: {e2}")
        print("Falling back to local file-based mock database (db/*.json)...")

        class MockCollection:
            def __init__(self, filename):
                self.filename = str(filename)
                self.data = []
                self._load()

            def _normalize_value(self, val):
                if isinstance(val, bytes):
                    return val.decode('utf-8')
                if isinstance(val, (datetime.date, datetime.datetime)):
                    return val.isoformat()
                if isinstance(val, ObjectId):
                    return str(val)
                if isinstance(val, dict):
                    return {k: self._normalize_value(v) for k, v in val.items()}
                if isinstance(val, list):
                    return [self._normalize_value(v) for v in val]
                return val

            def _normalize_doc(self, doc):
                return {k: self._normalize_value(v) for k, v in dict(doc).items()}
                
            def _load(self):
                if os.path.exists(self.filename):
                    try:
                        with open(self.filename, 'r', encoding='utf-8') as f:
                            loaded = json.load(f)
                            self.data = loaded if isinstance(loaded, list) else []
                    except Exception as e:
                        print(f"Failed to load {self.filename}: {e}")
                        self.data = []
                else:
                    self.data = []
                    
            def _save(self):
                try:
                    parent = os.path.dirname(self.filename)
                    if parent:
                        os.makedirs(parent, exist_ok=True)
                    serializable = [self._normalize_doc(doc) for doc in self.data]
                    with open(self.filename, 'w', encoding='utf-8') as f:
                        json.dump(serializable, f, indent=2)
                    self.data = serializable
                except Exception as e:
                    print(f"Failed to save {self.filename}: {e}")
                    
            def _doc_matches(self, doc, filter_dict):
                if not filter_dict:
                    return True
                for k, v in filter_dict.items():
                    doc_val = doc.get(k)
                    if k == '_id':
                        if str(doc_val) != str(v):
                            return False
                    elif isinstance(doc_val, str) and isinstance(v, bytes):
                        if doc_val != v.decode('utf-8'):
                            return False
                    elif isinstance(v, bytes):
                        if doc_val != v:
                            return False
                    elif doc_val != v:
                        return False
                return True

            def find_one(self, filter_dict, projection=None):
                self._load()
                for doc in self.data:
                    if self._doc_matches(doc, filter_dict):
                        res = dict(doc)
                        if 'password_hash' in res and isinstance(res['password_hash'], str):
                            res['password_hash'] = res['password_hash'].encode('utf-8')
                        if projection and '_id' in projection and projection['_id'] == 0:
                            res.pop('_id', None)
                        if projection and 'password_hash' in projection and projection['password_hash'] == 0:
                            res.pop('password_hash', None)
                        return res
                return None
                
            def insert_one(self, doc):
                self._load()
                doc_copy = self._normalize_doc(doc)
                if '_id' not in doc_copy:
                    doc_copy['_id'] = str(uuid.uuid4())
                self.data.append(doc_copy)
                self._save()
                return doc_copy
                
            def find(self, filter_dict=None, projection=None):
                self._load()
                if filter_dict is None:
                    filter_dict = {}
                results = []
                for doc in self.data:
                    if self._doc_matches(doc, filter_dict):
                        res = dict(doc)
                        if projection and '_id' in projection and projection['_id'] == 0:
                            res.pop('_id', None)
                        if projection and 'password_hash' in projection and projection['password_hash'] == 0:
                            res.pop('password_hash', None)
                        results.append(res)
                return results
                
            def count_documents(self, filter_dict):
                self._load()
                if not filter_dict:
                    return len(self.data)
                count = 0
                for doc in self.data:
                    if self._doc_matches(doc, filter_dict):
                        count += 1
                return count

            def update_one(self, filter_dict, update_dict):
                self._load()
                for doc in self.data:
                    if self._doc_matches(doc, filter_dict):
                        if '$set' in update_dict:
                            for k, v in update_dict['$set'].items():
                                doc[k] = v
                        else:
                            for k, v in update_dict.items():
                                doc[k] = v
                        self._save()
                        return True
                return False

            def delete_one(self, filter_dict):
                self._load()
                idx_to_remove = -1
                for i, doc in enumerate(self.data):
                    if self._doc_matches(doc, filter_dict):
                        idx_to_remove = i
                        break
                if idx_to_remove != -1:
                    self.data.pop(idx_to_remove)
                    self._save()
                    return True
                return False

        mock_db_dir = BASE_DIR / 'db'
        mock_db_dir.mkdir(parents=True, exist_ok=True)
        users_collection = MockCollection(mock_db_dir / 'users.json')
        sequences_collection = MockCollection(mock_db_dir / 'protein_sequences.json')
        predictions_collection = MockCollection(mock_db_dir / 'predictions.json')
        print(f"Local JSON mock database ready at {mock_db_dir}")

# Optional: ADMIN_EMAIL=<registered email> in .env gives that account admin rights at startup.
_ADMIN_EMAIL = (os.getenv('ADMIN_EMAIL') or '').strip()
if _ADMIN_EMAIL:
    try:
        _res = users_collection.update_one({"email": _ADMIN_EMAIL}, {"$set": {"role": "admin"}})
        # pymongo returns an UpdateResult, the local JSON DB returns a bool.
        if getattr(_res, "matched_count", _res):
            print(f"ADMIN_EMAIL: {_ADMIN_EMAIL} has admin rights.")
        else:
            print(f"ADMIN_EMAIL: no registered user {_ADMIN_EMAIL}; register it first, then restart.")
    except Exception as e:
        print(f"ADMIN_EMAIL: could not update role: {e}")

_NAMESPACE_ALIASES = {
    "f": "Molecular Function",
    "mf": "Molecular Function",
    "molecular_function": "Molecular Function",
    "molecular function": "Molecular Function",
    "p": "Biological Process",
    "bp": "Biological Process",
    "biological_process": "Biological Process",
    "biological process": "Biological Process",
    "c": "Cellular Component",
    "cc": "Cellular Component",
    "cellular_component": "Cellular Component",
    "cellular component": "Cellular Component",
}

def _normalize_namespace(raw_ns):
    if not raw_ns:
        return None
    return _NAMESPACE_ALIASES.get(str(raw_ns).strip().lower())

def _load_go_metadata():
    """Load official GO term names and namespaces from local files, MongoDB, and built-in maps."""
    meta = {}
    for go_id, name in GO_NAMES.items():
        meta[go_id] = {"name": name, "namespace": None}
    for go_id, name in GO_TERM_NAMES.items():
        meta[go_id] = {"name": name, "namespace": None}

    data_dir = BASE_DIR / 'data'
    json_path = data_dir / 'go_terms.json'
    if json_path.exists():
        try:
            payload = json.loads(json_path.read_text(encoding='utf-8'))
            if isinstance(payload, dict):
                for go_id, val in payload.items():
                    if isinstance(val, dict):
                        name = val.get('name') or val.get('term_name')
                        ns = _normalize_namespace(val.get('namespace') or val.get('aspect'))
                        if name:
                            meta[go_id] = {"name": name, "namespace": ns}
                    elif isinstance(val, str) and val:
                        existing = meta.get(go_id, {})
                        meta[go_id] = {"name": val, "namespace": existing.get("namespace")}
        except Exception as e:
            print(f"Warning: failed to load {json_path}: {e}")

    obo_path = data_dir / 'go-basic.obo'
    if obo_path.exists():
        try:
            cur_id = cur_name = cur_ns = None
            in_term = False
            with obo_path.open('r', encoding='utf-8') as f:
                for line in f:
                    s = line.strip()
                    if s == '[Term]':
                        if cur_id and cur_name:
                            meta[cur_id] = {"name": cur_name, "namespace": cur_ns}
                        in_term = True
                        cur_id = cur_name = cur_ns = None
                    elif s.startswith('[') and s.endswith(']'):
                        if cur_id and cur_name:
                            meta[cur_id] = {"name": cur_name, "namespace": cur_ns}
                        in_term = False
                        cur_id = cur_name = cur_ns = None
                    elif in_term:
                        if s.startswith('id: GO:'):
                            cur_id = s[4:].strip()
                        elif s.startswith('name: '):
                            cur_name = s[6:].strip()
                        elif s.startswith('namespace: '):
                            cur_ns = _normalize_namespace(s[11:].strip())
                if cur_id and cur_name:
                    meta[cur_id] = {"name": cur_name, "namespace": cur_ns}
        except Exception as e:
            print(f"Warning: failed to parse {obo_path}: {e}")

    # Supplement from MongoDB go_terms collection if present and populated
    try:
        if 'db' in globals() and db is not None:
            for doc in db['go_terms'].find({}, {"_id": 0}):
                go_id = doc.get('go_id') or doc.get('go_code') or doc.get('id')
                name = doc.get('name') or doc.get('term_name')
                ns = _normalize_namespace(doc.get('namespace') or doc.get('aspect'))
                if go_id and name:
                    meta[go_id] = {"name": name, "namespace": ns}
    except Exception:
        pass

    # Ensure benchmark fallback names always override generic placeholders
    for go_id, name in GO_TERM_NAMES.items():
        if go_id not in meta or not meta[go_id].get("name"):
            meta[go_id] = {"name": name, "namespace": meta.get(go_id, {}).get("namespace")}
    return meta

GO_METADATA = _load_go_metadata()

def _resolve_go_term(term):
    go_id = term.get("go_id") or term.get("id") or ""
    info = GO_METADATA.get(go_id, {})
    raw_name = term.get("term_name") or term.get("name") or ""
    if not raw_name or raw_name.startswith("Gene Ontology term "):
        resolved_name = (
            info.get("name")
            or GO_TERM_NAMES.get(go_id)
            or GO_NAMES.get(go_id)
            or raw_name
            or f"Gene Ontology term {go_id}"
        )
    else:
        resolved_name = raw_name

    resolved_ns = (
        info.get("namespace")
        or _normalize_namespace(term.get("namespace"))
        or ASPECT_MAP.get(term.get("aspect"))
        or "Unknown"
    )
    return {
        "go_id": go_id,
        "term_name": resolved_name,
        "namespace": resolved_ns,
        "confidence": round(float(term.get("confidence", 0.0)), 4),
    }

def _compute_ontology_distribution(go_terms):
    total = len(go_terms)
    counts = {
        "Molecular Function": 0,
        "Biological Process": 0,
        "Cellular Component": 0,
    }
    for term in go_terms:
        ns = _normalize_namespace(term.get("namespace"))
        if ns in counts:
            counts[ns] += 1
    return {
        ns: {
            "count": count,
            "percentage": round((count / total) * 100, 1) if total else 0.0,
        }
        for ns, count in counts.items()
    }

def _parse_threshold(raw_val, default=DEFAULT_CONFIDENCE_THRESHOLD):
    if raw_val is None or raw_val == "":
        return default
    try:
        val = float(raw_val)
    except (TypeError, ValueError):
        return default
    return max(0.0, min(1.0, val))

@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.get_json(silent=True) or {}
    
    full_name = data.get('full_name')
    email = data.get('email')
    password = data.get('password')
    # Force role to researcher regardless of input
    role = 'researcher'
    
    # Input validation
    if not full_name or not email or not password:
        return jsonify({"msg": "Missing required fields"}), 400
    if len(full_name.strip()) < 3:
        return jsonify({"msg": "Full name must be at least 3 characters"}), 400
    import re
    email_pattern = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
    if not re.match(email_pattern, email):
        return jsonify({"msg": "Invalid email format"}), 400
    if len(password) < 8:
        return jsonify({"msg": "Password must be at least 8 characters"}), 400
    
    if users_collection.find_one({"email": email}):
        return jsonify({"msg": "Email already registered"}), 400
    
    # Hash password
    salt = bcrypt.gensalt()
    password_hash = bcrypt.hashpw(password.encode('utf-8'), salt)
    
    user_doc = {
        "full_name": full_name,
        "email": email,
        "password_hash": password_hash,
        "role": role,
        "created_at": datetime.datetime.utcnow(),
        "password_updated": True  # New users have updated password
    }
    
    users_collection.insert_one(user_doc)
    
    return jsonify({"msg": "User registered successfully"}), 201

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json(silent=True) or {}
    email = data.get('email')
    password = data.get('password')
    
    if not email or not password:
        return jsonify({"msg": "Missing required fields"}), 400
        
    user = users_collection.find_one({"email": email})
    
    if not user:
        return jsonify({"msg": "Invalid credentials"}), 401
        
    if not bcrypt.checkpw(password.encode('utf-8'), user['password_hash']):
        return jsonify({"msg": "Invalid credentials"}), 401
        
    access_token = create_access_token(
        identity=email,
        additional_claims={"role": user.get('role', 'user')}
    )
    
    requires_update = not user.get('password_updated', True)
    return jsonify({
        "access_token": access_token,
        "role": user.get('role', 'user'),
        "email": user.get('email'),
        "full_name": user.get('full_name'),
        "requires_password_update": requires_update
    }), 200

# POST endpoint to initiate password reset
@app.route('/api/auth/forgot-password', methods=['POST'])
def forgot_password():
    data = request.get_json(silent=True) or {}
    email = data.get('email')
    # Generic response to avoid email enumeration
    message = {'message': 'If this email exists, reset link has been sent'}
    if not email:
        return jsonify(message), 200
    user = users_collection.find_one({'email': email})
    if user:
        # Generate token (valid 30 mins)
        token = serializer.dumps(email, salt='password-reset-salt')
        expiry = datetime.datetime.utcnow() + datetime.timedelta(minutes=30)
        users_collection.update_one({'_id': user['_id']}, {'$set': {'reset_token': token, 'reset_token_expiry': expiry}})
        # Send email
        reset_link = f'{FRONTEND_URL}/reset-password?token={token}'
        msg = Message('CAFA-6 Password Reset Request',
                      sender=app.config['MAIL_USERNAME'],
                      recipients=[email])
        msg.html = f'''<p>Hello,</p>
<p>You requested a password reset for your CAFA-6 account. Click the link below to set a new password. This link will expire in 30 minutes.</p>
<p><a href="{reset_link}">{reset_link}</a></p>
<p>If you did not request this, you can safely ignore this email.</p>
<p>Thanks,<br/>CAFA-6 Team</p>'''
        try:
            mail.send(msg)
        except Exception as e:
            print(f'Failed to send password reset email: {e}')
    return jsonify(message), 200

# GET endpoint to verify reset token validity
@app.route('/api/auth/verify-reset-token', methods=['GET'])
def verify_reset_token_endpoint():
    token = request.args.get('token')
    if not token:
        return jsonify({'valid': False}), 400
    try:
        email = serializer.loads(token, salt='password-reset-salt', max_age=1800)
    except (SignatureExpired, BadSignature):
        return jsonify({'valid': False}), 200
    user = users_collection.find_one({'email': email, 'reset_token': token})
    if not user:
        return jsonify({'valid': False}), 200
    return jsonify({'valid': True}), 200

# POST endpoint to reset password using token
@app.route('/api/auth/reset-password', methods=['POST'])
def reset_password_endpoint():
    data = request.get_json(silent=True) or {}
    token = data.get('token')
    new_password = data.get('new_password')
    confirm_password = data.get('confirm_password')
    if not token or not new_password or not confirm_password:
        return jsonify({'msg': 'Missing fields'}), 400
    if new_password != confirm_password:
        return jsonify({'msg': 'Passwords do not match'}), 400
    if len(new_password) < 8:
        return jsonify({'msg': 'Password must be at least 8 characters'}), 400
    try:
        email = serializer.loads(token, salt='password-reset-salt', max_age=1800)
    except SignatureExpired:
        return jsonify({'msg': 'Link expired'}), 400
    except BadSignature:
        return jsonify({'msg': 'Invalid link'}), 400
    user = users_collection.find_one({'email': email, 'reset_token': token})
    if not user:
        return jsonify({'msg': 'Invalid or expired token'}), 400
    # Update password
    salt = bcrypt.gensalt()
    password_hash = bcrypt.hashpw(new_password.encode('utf-8'), salt)
    update_fields = {
        'password_hash': password_hash,
        'password_updated': True,
        'reset_token': None,
        'reset_token_expiry': None
    }
    users_collection.update_one({'_id': user['_id']}, {'$set': update_fields})
    return jsonify({'msg': 'Password has been reset'}), 200

# PUT endpoint for logged‑in users to update password
@app.route('/api/auth/update-password', methods=['PUT'])
@jwt_required()
def update_password_endpoint():
    data = request.get_json(silent=True) or {}
    current_password = data.get('current_password')
    new_password = data.get('new_password')
    confirm_password = data.get('confirm_password')
    if not current_password or not new_password or not confirm_password:
        return jsonify({'msg': 'Missing fields'}), 400
    if new_password != confirm_password:
        return jsonify({'msg': 'Passwords do not match'}), 400
    if len(new_password) < 8:
        return jsonify({'msg': 'Password must be at least 8 characters'}), 400
    email = get_jwt_identity()
    user = users_collection.find_one({'email': email})
    if not user:
        return jsonify({'msg': 'User not found'}), 404
    if not bcrypt.checkpw(current_password.encode('utf-8'), user['password_hash']):
        return jsonify({'msg': 'Current password is incorrect'}), 400
    salt = bcrypt.gensalt()
    password_hash = bcrypt.hashpw(new_password.encode('utf-8'), salt)
    users_collection.update_one({'_id': user['_id']}, {'$set': {'password_hash': password_hash, 'password_updated': True}})
    return jsonify({'msg': 'Password updated successfully'}), 200


@app.route('/api/sequences/submit', methods=['POST'])
@jwt_required()
def submit_sequence():
    current_user_email = get_jwt_identity()
    data = request.get_json(silent=True) or {}

    sequence_name = data.get('sequence_name')
    fasta_string = data.get('fasta_string')

    if not sequence_name or not fasta_string:
        return jsonify({"msg": "Missing required fields"}), 400

    threshold = _parse_threshold(data.get('threshold'), DEFAULT_CONFIDENCE_THRESHOLD)
    job_id = str(uuid.uuid4())
    start_time = time.time()
    go_terms = []
    info = {}

    try:
        go_terms, info = get_predictor().predict_with_info(
            fasta_string,
            sequence_name=sequence_name,
            threshold=threshold,
            max_terms=MAX_PREDICTED_TERMS,
        )
    except Exception as e:
        print(f"Prediction failed, using composition fallback: {e}")
        go_terms = numpy_fallback_predict(
            fasta_string, sequence_name=sequence_name,
            threshold=threshold if threshold is not None else 0.0,
        )
        info = {
            "inference_mode": "composition_fallback",
            "message": f"Prediction failed ({e}). Amino-acid composition heuristics shown, not model predictions.",
        }

    inference_mode = info.get("inference_mode", "composition_fallback")
    inference_message = info.get("message", "")
    if not go_terms and inference_mode != "composition_fallback":
        inference_message = (inference_message + " No GO terms passed the confidence threshold.").strip()

    # Filter out generic root GO terms, resolve official names/namespaces, sort descending (safety cap 500)
    filtered_go_terms = [
        _resolve_go_term(term)
        for term in go_terms
        if term.get("go_id") not in EXCLUDED_GO_IDS
    ]
    go_terms = sorted(
        filtered_go_terms,
        key=lambda x: x.get('confidence', 0),
        reverse=True,
    )[:MAX_PREDICTED_TERMS]

    exec_ms = (time.time() - start_time) * 1000
    ontology_distribution = _compute_ontology_distribution(go_terms)

    sequence_doc = {
        "job_id": job_id,
        "sequence_name": sequence_name,
        "fasta_string": fasta_string,
        "user_email": current_user_email,
        "upload_date": datetime.datetime.utcnow(),
        "status": "Completed"
    }

    prediction_doc = {
        "job_id": job_id,
        "user_email": current_user_email,
        "sequence_name": sequence_name,
        "status": "Completed",
        "inference_mode": inference_mode,
        "matched_protein_id": info.get("matched_protein_id"),
        "confidence_score": max([t["confidence"] for t in go_terms]) if go_terms else 0.0,
        "confidence_threshold": threshold if threshold is not None else "per_ontology",
        "total_terms": len(go_terms),
        "ontology_distribution": ontology_distribution,
        "similarity": info.get("similarity"),
        "execution_ms": exec_ms,
        "message": inference_message,
        "go_terms": go_terms
    }

    try:
        sequences_collection.insert_one(sequence_doc)
        predictions_collection.insert_one(prediction_doc)
    except Exception as e:
        print(f"Failed to persist sequence/prediction, retrying: {e}")
        try:
            sequences_collection.insert_one(sequence_doc)
        except Exception:
            pass
        try:
            predictions_collection.insert_one(prediction_doc)
        except Exception:
            pass

    try:
        return jsonify({
            "job_id": job_id,
            "status": "Completed",
            "inference_mode": inference_mode,
            "message": inference_message,
            "confidence_threshold": prediction_doc["confidence_threshold"],
            "total_terms": len(go_terms),
            "ontology_distribution": ontology_distribution,
            "go_terms": go_terms
        }), 201
    except Exception as e:
        print(f"Submit response serialization failed: {e}")
        return jsonify({
            "job_id": job_id,
            "status": "Completed",
            "confidence_threshold": threshold if threshold is not None else "per_ontology",
            "total_terms": len(go_terms) if isinstance(go_terms, list) else 0,
            "go_terms": go_terms if isinstance(go_terms, list) else []
        }), 201

@app.route('/api/sequences/history', methods=['GET'])
@jwt_required()
def get_history():
    current_user_email = get_jwt_identity()
    
    sequences = list(sequences_collection.find(
        {"user_email": current_user_email},
        {"_id": 0}  # Exclude MongoDB ObjectId
    ))
    # Newest first: the dashboard opens history[0] as the latest prediction.
    # Mongo stores datetimes, the local JSON DB stores ISO strings; both sort correctly as ISO text.
    def _upload_key(doc):
        val = doc.get("upload_date")
        return val.isoformat() if isinstance(val, (datetime.date, datetime.datetime)) else str(val or "")
    sequences.sort(key=_upload_key, reverse=True)

    return jsonify(sequences), 200

@app.route('/api/predictions/<job_id>', methods=['GET'])
@jwt_required()
def get_prediction(job_id):
    prediction = predictions_collection.find_one(
        {"job_id": job_id},
        {"_id": 0}
    )

    if not prediction:
        return jsonify({"msg": f"Prediction {job_id} not found"}), 404

    # Only the owner (or an admin) may read a prediction. Older records have no
    # user_email on the prediction, so fall back to the matching sequence record.
    current_user_email = get_jwt_identity()
    owner = prediction.get("user_email")
    if not owner:
        seq = sequences_collection.find_one({"job_id": job_id}, {"_id": 0})
        owner = (seq or {}).get("user_email")
    if owner and owner != current_user_email and get_jwt().get("role") != "admin":
        return jsonify({"msg": f"Prediction {job_id} not found"}), 404

    if prediction and "go_terms" in prediction and isinstance(prediction["go_terms"], list):
        resolved_terms = [
            _resolve_go_term(t)
            for t in prediction["go_terms"]
            if t.get("go_id") not in EXCLUDED_GO_IDS
        ]
        resolved_terms.sort(key=lambda x: x.get("confidence", 0), reverse=True)
        prediction["go_terms"] = resolved_terms[:MAX_PREDICTED_TERMS]
        prediction["total_terms"] = len(prediction["go_terms"])
        prediction["ontology_distribution"] = _compute_ontology_distribution(prediction["go_terms"])

    return jsonify(prediction), 200

def admin_required(fn=None):
    """
    Decorator to enforce JWT authentication and verify that incoming request's
    token (or associated user) has role == 'admin'.
    Returns 401 Unauthorized for non-admins or missing/invalid tokens.
    """
    def actual_decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            try:
                verify_jwt_in_request()
            except Exception as e:
                return jsonify({"msg": f"Authentication required: {str(e)}"}), 401
                
            claims = get_jwt()
            role = claims.get('role')
            current_user_email = get_jwt_identity()
            
            # If role is not embedded in token claims, verify directly in database
            if not role and current_user_email:
                user = users_collection.find_one({"email": current_user_email})
                if user:
                    role = user.get('role')
                    
            if role != 'admin':
                return jsonify({"msg": "Unauthorized: Admin privileges required"}), 401
                
            return func(*args, **kwargs)
        return wrapper

    if fn is not None:
        return actual_decorator(fn)
    return actual_decorator


def find_user_by_id_or_email(user_id):
    """Safely find a user document and its match filter by ObjectId, string _id, or email."""
    # 1. Try matching by ObjectId
    try:
        user = users_collection.find_one({"_id": ObjectId(user_id)})
        if user:
            return user, {"_id": ObjectId(user_id)}
    except (InvalidId, TypeError, ValueError):
        pass

    # 2. Try matching by string _id
    user = users_collection.find_one({"_id": str(user_id)})
    if user:
        return user, {"_id": str(user_id)}

    # 3. Try matching by email
    user = users_collection.find_one({"email": user_id})
    if user:
        return user, {"email": user_id}

    return None, None


def _term_confidence(term):
    try:
        return float(term.get('confidence', 0) or 0)
    except (TypeError, ValueError):
        return 0.0


def _term_id(term):
    return term.get('go_id') or term.get('id') or ''


TRAINING_REPORT_CANDIDATES = [
    BASE_DIR / 'data' / 'training_report_v4.json',
    BASE_DIR.parent / 'cafa v4' / 'artifacts' / 'reports' / 'training_report_v4.json',
]
ASPECT_CODES = [
    ("F", "MF", "Molecular Function"),
    ("P", "BP", "Biological Process"),
    ("C", "CC", "Cellular Component"),
]


def _load_training_report():
    for path in TRAINING_REPORT_CANDIDATES:
        if path.exists():
            with path.open('r', encoding='utf-8') as f:
                return json.load(f), path
    return None, None


def _round(value, digits=4):
    try:
        return round(float(value), digits)
    except (TypeError, ValueError):
        return None


@app.route('/api/evaluation/stats', methods=['GET'])
@jwt_required()
def get_evaluation_stats():
    """
    Real validation metrics from the training notebook (training_report_v4.json):
    per-ontology weighted Fmax, precision and recall at the Fmax threshold, on the
    grouped holdout. Plus usage counts from stored predictions (not accuracy).
    """
    try:
        report, report_path = _load_training_report()

        predictions = list(predictions_collection.find({}, {"_id": 0}))
        confidences = []
        for pred in predictions:
            terms = pred.get('go_terms') or pred.get('goTerms') or []
            if isinstance(terms, list):
                confidences.extend(_term_confidence(t) for t in terms)
        usage = {
            "total_sequences": len(predictions),
            "average_confidence": round(sum(confidences) / len(confidences), 4) if confidences else 0.0,
        }

        if not report:
            return jsonify({
                "available": False,
                "msg": "training_report_v4.json not found; copy it to cafa6-backend/data/.",
                **usage,
            }), 200

        v4 = report.get("v4", {})
        per_aspect = []
        for key, code, name in ASPECT_CODES:
            m = (v4.get("per_aspect") or {}).get(key, {})
            per_aspect.append({
                "aspect": code,
                "name": name,
                "fmax": _round(m.get("fmax")),
                "precision": _round(m.get("precision")),
                "recall": _round(m.get("recall")),
                "threshold": _round(m.get("threshold"), 2),
            })

        comparison = []
        for row in report.get("comparison", []):
            comparison.append({
                "model": row.get("Model"),
                "mean": _round(row.get("Mean wFmax")),
                "MF": _round(row.get("MF wFmax")),
                "BP": _round(row.get("BP wFmax")),
                "CC": _round(row.get("CC wFmax")),
            })

        return jsonify({
            "available": True,
            "source": report_path.name,
            "model": "V4 DIAMOND + GO graph",
            "metric": "weighted Fmax (proxy wFmax, grouped holdout)",
            "mean_wfmax": _round(v4.get("proxy_wFmax")),
            "target": _round(v4.get("target")),
            "per_aspect": per_aspect,
            "comparison": comparison,
            "train_proteins": report.get("train_proteins"),
            "validation_proteins": (report.get("v2") or {}).get("validation_proteins"),
            "caveat": report.get("claim_rule"),
            **usage,
        }), 200
    except Exception as e:
        return jsonify({"msg": f"Failed to retrieve evaluation stats: {str(e)}"}), 500


@app.route('/api/admin/stats', methods=['GET'])
@admin_required()
def get_admin_stats():
    """
    Admin dashboard statistics endpoint:
    Returns total users count, total sequences submitted, system status, and model version.
    """
    try:
        total_users = users_collection.count_documents({})
        total_submissions = sequences_collection.count_documents({})
        return jsonify({
            "total_users": total_users,
            "total_submissions": total_submissions,
            "system_status": "Operational",
            "model_version": "CAFA-6 V4 (ESM2 head + precomputed V4 scores)"
        }), 200
    except Exception as e:
        return jsonify({"msg": f"Failed to retrieve admin stats: {str(e)}"}), 500


@app.route('/api/admin/users', methods=['GET'])
@admin_required()
def get_admin_users():
    """
    Admin user management endpoint:
    Returns all registered users with clean string IDs, serialized dates,
    calculated sequence submissions count, and binary password_hash excluded.
    """
    try:
        raw_users = list(users_collection.find({}, {"password_hash": 0}))
        users_list = []
        for u in raw_users:
            user_id_str = str(u.get('_id', ''))
            user_email = u.get('email', '')
            
            # Format created_at date
            created_at_val = u.get('created_at')
            if isinstance(created_at_val, (datetime.date, datetime.datetime)):
                created_at_val = created_at_val.isoformat()
            elif created_at_val is not None:
                created_at_val = str(created_at_val)

            # Calculate submission count for this specific user
            sub_count = 0
            try:
                sub_count = sequences_collection.count_documents({"user_email": user_email})
            except Exception:
                sub_count = 0

            users_list.append({
                "id": user_id_str,
                "_id": user_id_str,
                "full_name": u.get('full_name', 'Unnamed User'),
                "email": user_email,
                "role": u.get('role', 'researcher'),
                "created_at": created_at_val,
                "submissions": sub_count
            })

        return jsonify(users_list), 200
    except Exception as e:
        return jsonify({"msg": f"Failed to retrieve users: {str(e)}"}), 500


@app.route('/api/admin/users/<user_id>/role', methods=['PUT'])
@admin_required()
def update_user_role(user_id):
    """
    Admin endpoint to update a user's role (e.g. promote researcher to admin).
    """
    try:
        data = request.get_json(silent=True) or {}
        new_role = data.get('role')
        if not new_role:
            return jsonify({"msg": "Field 'role' is required"}), 400

        new_role = str(new_role).strip().lower()
        allowed_roles = ['admin', 'researcher', 'user']
        if new_role not in allowed_roles:
            return jsonify({
                "msg": f"Invalid role '{new_role}'. Allowed roles: {', '.join(allowed_roles)}"
            }), 400

        target_user, match_filter = find_user_by_id_or_email(user_id)
        if not target_user:
            return jsonify({"msg": "User Not Found"}), 404

        users_collection.update_one(match_filter, {"$set": {"role": new_role}})

        return jsonify({
            "msg": f"Role for user {target_user.get('email')} updated to {new_role} successfully",
            "user_id": str(target_user.get('_id', user_id)),
            "role": new_role
        }), 200
    except Exception as e:
        return jsonify({"msg": f"Failed to update user role: {str(e)}"}), 500


@app.route('/api/admin/users/<user_id>', methods=['DELETE'])
@admin_required()
def delete_user(user_id):
    """
    Admin endpoint to remove a user from the system.
    Prevents self-deletion of currently logged-in admin.
    """
    try:
        current_user_email = get_jwt_identity()
        target_user, match_filter = find_user_by_id_or_email(user_id)
        if not target_user:
            return jsonify({"msg": "User Not Found"}), 404

        if target_user.get('email') == current_user_email:
            return jsonify({"msg": "Cannot delete your own admin account"}), 400

        users_collection.delete_one(match_filter)

        return jsonify({
            "msg": f"User {target_user.get('email')} removed successfully",
            "user_id": str(target_user.get('_id', user_id))
        }), 200
    except Exception as e:
        return jsonify({"msg": f"Failed to delete user: {str(e)}"}), 500

if __name__ == '__main__':
    # CAFA6_PRELOAD=1 loads the model (and downloads ESM2 on first run) at startup
    # instead of on the first submitted sequence.
    if os.getenv('CAFA6_PRELOAD', '0') == '1':
        warm_up_in_background()
    # The reloader would start a second process and load the 2.5 GB ESM2 model twice.
    app.run(port=5000, debug=os.getenv('FLASK_DEBUG', '1') == '1', use_reloader=False)
