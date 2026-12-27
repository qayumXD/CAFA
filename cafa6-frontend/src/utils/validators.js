// src/utils/validators.js

/**
 * Validates a FASTA format string and checks if sequences contain only standard 20 amino acids.
 * Standard 20 AA: A, C, D, E, F, G, H, I, K, L, M, N, P, Q, R, S, T, V, W, Y
 */
export const validateFasta = (input) => {
  if (!input || input.trim() === '') {
    return { isValid: false, error: 'Sequence cannot be empty.' };
  }

  const lines = input.trim().split('\n');
  let hasHeader = false;
  let sequence = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line === '') continue;

    if (line.startsWith('>')) {
      hasHeader = true;
      // If we already have a sequence, we could validate it here if we support multiple sequences
    } else {
      sequence += line.toUpperCase();
    }
  }

  if (!hasHeader) {
    return { isValid: false, error: 'Input must start with a FASTA header (e.g., >Sequence1).' };
  }

  if (sequence.length === 0) {
    return { isValid: false, error: 'No sequence found after the header.' };
  }

  // Regex for standard 20 amino acids, case insensitive
  const standardAARegex = /^[ACDEFGHIKLMNPQRSTVWY]+$/i;
  
  if (!standardAARegex.test(sequence)) {
    const invalidChars = [...new Set(sequence.replace(/[ACDEFGHIKLMNPQRSTVWY]/gi, '').split(''))];
    return { 
      isValid: false, 
      error: `Sequence contains invalid characters. Only standard 20 amino acids are allowed. Found: ${invalidChars.join(', ')}` 
    };
  }

  return { isValid: true, error: null, formattedSequence: sequence };
};
