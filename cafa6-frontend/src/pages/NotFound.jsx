import { Link } from 'react-router-dom';
import { AlertTriangle, Home } from 'lucide-react';

const NotFound = () => {
  return (
    <div className="min-h-[80vh] bg-[#EFF4F4] flex flex-col items-center justify-center p-4">
      <div className="helix-card p-10 max-w-md w-full text-center">
        <div className="flex flex-col items-center">
          <div className="inline-flex items-center justify-center p-4 bg-[#FEF6E6] rounded-2xl mb-6 border border-[#F2DFB5]">
            <AlertTriangle className="w-10 h-10 text-[#D99A3D]" />
          </div>

          <p className="helix-eyebrow mb-2">ERROR 404</p>
          <h1 className="font-serif text-4xl font-medium text-[#0B2533] tracking-tight mb-2">
            Page Not Found
          </h1>

          <p className="text-sm text-[#5B6F7A] mb-8 leading-relaxed">
            The page you are looking for doesn't exist or has been moved.
          </p>

          <Link
            to="/"
            className="inline-flex items-center justify-center px-6 py-3 bg-[#0E8B7C] hover:bg-[#0B7A6D] text-white rounded-2xl text-sm font-semibold shadow-[0_10px_24px_rgba(14,139,124,0.24)] transition-all focus:outline-none focus:ring-2 focus:ring-[#0E8B7C] focus:ring-offset-2 group"
          >
            <Home className="w-4 h-4 mr-2 group-hover:-translate-y-0.5 transition-transform" />
            Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
