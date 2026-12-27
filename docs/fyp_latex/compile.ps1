# HelixScope (CAFA-6) FYP LaTeX Compilation Script (Windows PowerShell)
$ErrorActionPreference = "Continue"
Set-Location -LiteralPath (Split-Path -Parent $MyInvocation.MyCommand.Path)

Write-Host "Pass 1: pdflatex..."
pdflatex -interaction=nonstopmode main.tex | Out-Null
Write-Host "Running bibtex..."
bibtex main | Out-Null
Write-Host "Pass 2: pdflatex..."
pdflatex -interaction=nonstopmode main.tex | Out-Null
Write-Host "Pass 3: pdflatex..."
pdflatex -interaction=nonstopmode main.tex | Out-Null

if (Test-Path "main.pdf") {
    Write-Host "Generated main.pdf successfully." -ForegroundColor Green
} else {
    Write-Host "PDF generation failed. Check main.log." -ForegroundColor Red
}
