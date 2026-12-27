from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass


VALID_AMINO_ACIDS = frozenset("ACDEFGHIKLMNPQRSTVWYBXZJUO")
IDENTIFIER_RE = re.compile(r"[^A-Za-z0-9_.|:-]+")


class FastaValidationError(ValueError):
    pass


@dataclass(frozen=True)
class FastaRecord:
    protein_id: str
    description: str
    sequence: str

    @property
    def sequence_hash(self) -> str:
        return hashlib.sha256(self.sequence.encode("ascii")).hexdigest()


def parse_fasta(raw: str, max_sequences: int = 25, max_length: int = 10000) -> list[FastaRecord]:
    if not raw or not raw.strip():
        raise FastaValidationError("Enter a protein sequence or upload a FASTA file.")

    raw = raw.replace("\r\n", "\n").replace("\r", "\n").strip()
    records: list[tuple[str, str, list[str]]] = []
    current_id = "manual-sequence"
    current_description = "Manual sequence entry"
    current_lines: list[str] = []
    saw_header = False

    for line_number, original_line in enumerate(raw.split("\n"), start=1):
        line = original_line.strip()
        if not line:
            continue
        if line.startswith(">"):
            saw_header = True
            if current_lines:
                records.append((current_id, current_description, current_lines))
                current_lines = []
            header = line[1:].strip()
            if not header:
                raise FastaValidationError(f"FASTA header on line {line_number} is empty.")
            parts = header.split(maxsplit=1)
            current_id = IDENTIFIER_RE.sub("_", parts[0])[:120] or f"sequence-{len(records) + 1}"
            current_description = parts[1][:500] if len(parts) > 1 else ""
            continue
        if saw_header and current_id == "manual-sequence":
            raise FastaValidationError("Sequence data appears before the first FASTA header.")
        current_lines.append(line)

    if current_lines:
        records.append((current_id, current_description, current_lines))
    if not records:
        raise FastaValidationError("No protein sequences were found.")
    if len(records) > max_sequences:
        raise FastaValidationError(f"A maximum of {max_sequences} sequences can be submitted at once.")

    parsed: list[FastaRecord] = []
    for index, (protein_id, description, lines) in enumerate(records, start=1):
        sequence = "".join(lines).upper()
        if sequence.endswith("*"):
            sequence = sequence[:-1]
        invalid = sorted(set(sequence) - VALID_AMINO_ACIDS)
        if invalid:
            shown = ", ".join(repr(char) for char in invalid[:8])
            raise FastaValidationError(
                f"Sequence {protein_id or index} contains invalid amino-acid characters: {shown}."
            )
        if len(sequence) < 10:
            raise FastaValidationError(f"Sequence {protein_id or index} must contain at least 10 residues.")
        if len(sequence) > max_length:
            raise FastaValidationError(
                f"Sequence {protein_id or index} is {len(sequence):,} residues; the limit is {max_length:,}."
            )
        parsed.append(FastaRecord(protein_id=protein_id, description=description, sequence=sequence))
    return parsed
