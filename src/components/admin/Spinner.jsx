import { LoaderCircle } from 'lucide-react';

/**
 * Small spinning indicator; decorative (pair it with visible text).
 * @param {{ className?: string }} props
 */
export default function Spinner({ className = 'h-5 w-5' }) {
  return <LoaderCircle aria-hidden="true" className={`animate-spin motion-reduce:animate-none ${className}`} />;
}
