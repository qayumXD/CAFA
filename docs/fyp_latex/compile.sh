#!/bin/bash
# HelixScope (CAFA-6) FYP LaTeX Compilation Script

set -e
cd "$(dirname "$0")"

echo "========================================="
echo "HelixScope FYP LaTeX Compilation Script"
echo "========================================="

echo "Pass 1: Initial pdflatex..."
pdflatex -interaction=nonstopmode main.tex > /dev/null 2>&1 || true

echo "Resolving bibliography (bibtex)..."
bibtex main > /dev/null 2>&1 || true

echo "Pass 2: Resolving cross-references..."
pdflatex -interaction=nonstopmode main.tex > /dev/null 2>&1 || true

echo "Pass 3: Final pdflatex..."
pdflatex -interaction=nonstopmode main.tex > /dev/null 2>&1

if [ -f "main.pdf" ]; then
    echo "PDF generated: main.pdf ($(du -h main.pdf | cut -f1), $(pdfinfo main.pdf 2>/dev/null | grep Pages | awk '{print $2}') pages)"
else
    echo "PDF generation failed. Inspect main.log."
    exit 1
fi
