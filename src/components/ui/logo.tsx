import React from "react";

// Option 1: Rupee Symbol + Audio Waves (Voice + Indian Finance)
export function RupeeVoiceLogo({ className = "size-8 text-primary" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <circle cx="16" cy="16" r="14" className="fill-primary/10 stroke-primary" strokeWidth="2" />
      {/* Rupee Symbol */}
      <path d="M11 9H19M11 13H18M11 9V17C13 17 16 16.5 16 14M11 17L17 23" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Voice waves */}
      <path d="M22 12C23 13.5 23 16.5 22 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M25 10C27 12.5 27 17.5 25 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// Option 2: Home + Financial Ledger (Ghar + Khata)
export function HomeLedgerLogo({ className = "size-8 text-primary" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      {/* House contour */}
      <path d="M6 15L16 6L26 15V25C26 25.5 25.5 26 25 26H7C6.5 26 6 25.5 6 25V15Z" className="fill-primary/10 stroke-primary" strokeWidth="2" strokeLinejoin="round" />
      {/* Ledger lines inside */}
      <path d="M11 14H21M11 18H21M11 22H17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// Option 3: Wallet + Microphone (Voice Assistant for Money)
export function VoiceWalletLogo({ className = "size-8 text-primary" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      {/* Wallet body */}
      <rect x="5" y="8" width="22" height="17" rx="3" className="fill-primary/10 stroke-primary" strokeWidth="2" />
      <path d="M5 13H27" stroke="currentColor" strokeWidth="2" />
      {/* Mic icon overlay */}
      <rect x="14" y="15" width="4" height="6" rx="2" fill="currentColor" />
      <path d="M12 18C12 20.2 13.8 22 16 22C18.2 22 20 20.2 20 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

// Option 4: Minimalist Brand "G" with Voice Wave
export function GharkhataGLogo({ className = "size-8 text-primary" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      {/* Letter G */}
      <path d="M21 12C19.5 10.2 16.8 9.5 14.5 10.5C11.8 11.7 10 14.4 10 17.5C10 21 12.8 23.5 16.5 23.5C19.5 23.5 21.5 21.8 22 19H16.5" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {/* Small mic wave in white */}
      <circle cx="24" cy="11" r="1.5" fill="#4ADE80" />
    </svg>
  );
}