import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { validateFasta } from '../utils/validators';
import mockApi from '../services/api';
import { AlertCircle, CheckCircle2, FileText, Send, Sparkles } from 'lucide-react';
import { cn } from '../utils/cn';

const SequenceSubmission = () => {
  const [sequenceName, setSequenceName] = useState('');
  const [fastaInput, setFastaInput] = useState('');
  const [validation, setValidation] = useState({ isValid: false, error: null });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [touched, setTouched] = useState(false);
  const navigate = useNavigate();

  const handleInputChange = (e) => {
    const val = e.target.value;
    setFastaInput(val);
    setTouched(true);
    if (val.trim() === '') {
      setValidation({ isValid: false, error: null });
    } else {
      setValidation(validateFasta(val));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validation.isValid) return;

    setIsSubmitting(true);
    try {
      const response = await mockApi.submitSequence(sequenceName, fastaInput);
      navigate(`/dashboard?jobId=${response.data.jobId}`);
    } catch (error) {
      console.error("Submission failed", error);
      alert("Submission failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const fillExample = () => {
    const example = `>sp|P00519|ABL1_HUMAN Tyrosine-protein kinase ABL1
MLEICLKLVGCKSKKGLSSSSSCYLEEALQRPVASDFEPQGLSEAARWNSKENLLAGPSE
NDPNLFVALYDFVASGDNTLSITKGEKLRVLGYNHNGEWCEAQTKNGQGWVPSNYITPVN
SLEKHSWYHGPVSRNAAEYLLSSGINGSFLVRESESSPGQRSISLRYEGRVYHYRINTAS
DGKLYVSSESRFNTLAELVHHHSTVADGLITTLHYPAPKRNKPTVYGVSPNYDKWEMERT
DITMKHKLGGGQYGEVYEGVWKKYSLTVAVKTLKEDTMEVEEFLKEAAVMKEIKHPNLVQ
LLGVCTREPPFYIITEFMTYGNLLDYLRECNRQEVNAVVLLYMATQISSAMEYLEKKNFI
HRDLAARNCLVGENHLVKVADFGLSRLMTGDTYTAHAGAKFPIKWTAPESLAYNKFSIKS
DVWAFGVLLWEIATYGMSPYPGIDLSQVYELLEKDYRMERPEGCPEKVYELMRACWQWNP
SDRPSFAEIHQAFETMFQESSISDEVEKELGKQGVRGAVSTLLQAPELPTKTRTSRRAAE
HRDTTDVPEMPHSKGQGESDPLDHEPAVSPLLPRKERGPPEGGLNEDERLLPKDKKTNLF
SALIKKKKKTAPTPPKRSSSFREMDGQPERRGAGEEEGRDISNGALAFTPLDTADPAKSP
KPSNGAGVPNGALRESGGSGIRGDLRILGIWGQDPNEVPRIGIWGQDPNEVPRIGIWGQD
PNEVPRIGIWGQDPNEVPRIGIWGQDPNEVPRIGIWGQDPNEVPRIGIWGQDPNEVPRIG
IWGQDPNEVPRIGIWGQDPNEVPRIGIWGQDPNEVP`;
    setFastaInput(example);
    setValidation(validateFasta(example));
    setTouched(true);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <p className="helix-eyebrow">PROTEIN ANNOTATION INPUT</p>
        <h2 className="font-serif text-3xl font-medium text-[#0B2533] tracking-tight mt-1.5">
          Submit Sequence
        </h2>
        <p className="text-sm text-[#5B6F7A] mt-1.5">
          Enter a protein sequence in FASTA format for function prediction.
        </p>
      </div>

      <div className="helix-card p-7 md:p-10">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#0B2533]">
              Sequence Name (Optional)
            </label>
            <input
              type="text"
              value={sequenceName}
              onChange={(e) => setSequenceName(e.target.value)}
              className="w-full h-12 px-4 bg-white border border-[#DCE5E6] rounded-xl text-sm text-[#0B2533] placeholder-[#8FA7B3] focus:outline-none focus:ring-2 focus:ring-[#0E8B7C]/20 focus:border-[#0E8B7C] transition-all"
              placeholder="e.g. My Custom Protein"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#0B2533] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#0E8B7C]" />
                <span>FASTA Input</span>
              </label>
              <button
                type="button"
                onClick={fillExample}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:text-[#0B7A6D] bg-[#DDF3EE] hover:bg-[#CBECE4] px-3.5 py-1.5 rounded-full border border-[#B5E8DD] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Load Example
              </button>
            </div>

            <div className="relative">
              <textarea
                value={fastaInput}
                onChange={handleInputChange}
                rows={12}
                className={cn(
                  'w-full px-4 py-3.5 bg-[#F8FAFA] border rounded-xl text-[#0B2533] font-mono text-sm leading-relaxed placeholder-[#8FA7B3] focus:outline-none focus:ring-2 focus:bg-white transition-all resize-y',
                  touched && validation.error
                    ? 'border-[#E11D48] focus:ring-[#E11D48]/20'
                    : touched && validation.isValid
                    ? 'border-[#0F9F6E] focus:ring-[#0F9F6E]/20'
                    : 'border-[#DCE5E6] focus:border-[#0E8B7C] focus:ring-[#0E8B7C]/20'
                )}
                placeholder=">Sequence_Name&#10;MTEITAAMVKELRESTGAGMMDCKNALSETNGDFDKAVQLLREKGLGKAAKKADRLAAEGLA"
              />
            </div>

            {/* Validation Feedback */}
            <div className="min-h-[24px]">
              {touched && validation.error && (
                <div className="flex items-start text-[#BE123C] text-sm">
                  <AlertCircle className="w-4 h-4 mr-1.5 shrink-0 mt-0.5" />
                  <span>{validation.error}</span>
                </div>
              )}
              {touched && validation.isValid && (
                <div className="flex items-center text-[#0F9F6E] text-sm font-medium">
                  <CheckCircle2 className="w-4 h-4 mr-1.5 shrink-0" />
                  <span>Valid FASTA format containing standard amino acids.</span>
                </div>
              )}
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={!validation.isValid || isSubmitting}
              className="h-12 px-7 bg-[#0E8B7C] hover:bg-[#0B7A6D] text-white rounded-2xl font-semibold text-sm shadow-[0_10px_24px_rgba(14,139,124,0.24)] transition-all focus:outline-none focus:ring-2 focus:ring-[#0E8B7C] focus:ring-offset-2 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none group"
            >
              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  <span>Run Prediction</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SequenceSubmission;
