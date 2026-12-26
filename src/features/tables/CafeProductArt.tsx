import React, { useId } from 'react';
import { CafeCategory } from '../../types/cafe.types';
import { Coffee, CupSoda, Sandwich, UtensilsCrossed } from 'lucide-react';

interface CafeProductArtProps {
  id?: string;
  name: string;
  category?: CafeCategory;
  imageUrl?: string;
  size?: 'sm' | 'md';
  className?: string;
}

type ArtVariant =
  | 'fanta'
  | 'redbull'
  | 'amul_cool'
  | 'hell'
  | 'cola'
  | 'water'
  | 'fries'
  | 'peri_fries'
  | 'sandwich'
  | 'maggi'
  | 'cold_coffee'
  | 'nachos'
  | 'fallback';

function detectArtVariant(id: string | undefined, name: string): ArtVariant {
  const key = `${id || ''} ${name}`.toLowerCase();
  if (key.includes('fanta') || key.includes('orange soda') || key.includes('mirinda')) return 'fanta';
  if (key.includes('redbull') || key.includes('red bull')) return 'redbull';
  if (key.includes('amul') || key.includes('flavoured milk') || key.includes('milk')) return 'amul_cool';
  if (key.includes('hell')) return 'hell';
  if (key.includes('cola') || key.includes('coke') || key.includes('pepsi') || key.includes('thums')) return 'cola';
  if (key.includes('water') || key.includes('bisleri') || key.includes('kinley')) return 'water';
  if (key.includes('peri') && key.includes('fries')) return 'peri_fries';
  if (key.includes('fries')) return 'fries';
  if (key.includes('sandwich')) return 'sandwich';
  if (key.includes('maggi') || key.includes('noodle')) return 'maggi';
  if (key.includes('coffee') || key.includes('frappe') || key.includes('mocha')) return 'cold_coffee';
  if (key.includes('nacho')) return 'nachos';
  return 'fallback';
}

const ProductSvg: React.FC<{ variant: ArtVariant }> = ({ variant }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gid = (name: string) => `${uid}-${name}`;
  switch (variant) {
    case 'fanta':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id={gid('fanta-liq')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFB02E" />
              <stop offset="55%" stopColor="#FF7A00" />
              <stop offset="100%" stopColor="#E65100" />
            </linearGradient>
            <linearGradient id={gid('glass-sheen')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.58" />
              <stop offset="35%" stopColor="#FFFFFF" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.28" />
            </linearGradient>
          </defs>
          <ellipse cx="48" cy="84" rx="22" ry="4.5" fill="#14243D" opacity="0.1" />
          {/* Splash drops */}
          <path d="M36 22 Q32 14 27 16 Q31 20 34 25 Z" fill="#FF921C" opacity="0.88" />
          <path d="M58 20 Q65 11 71 15 Q65 19 61 25 Z" fill="#FF8400" opacity="0.88" />
          <circle cx="43" cy="14" r="2.2" fill="#FF9E2C" />
          <circle cx="52" cy="11" r="1.7" fill="#FFB84D" />
          <circle cx="67" cy="21" r="1.9" fill="#FF8B14" />
          {/* Tall glass */}
          <path d="M29 24 H67 L61 81 Q60.5 84 57 84 H39 Q35.5 84 35 81 Z" fill="#FFF4E6" stroke="#D9E2EE" strokeWidth="1.2" />
          <path d="M31.5 31 H64.5 L59.4 79.5 Q59 81.5 56.5 81.5 H39.5 Q37 81.5 36.6 79.5 Z" fill={`url(#${gid('fanta-liq')})`} />
          {/* Foam rim */}
          <ellipse cx="48" cy="31" rx="16.5" ry="3.2" fill="#FFE0A6" />
          {/* Ice cubes */}
          <rect x="37" y="34" width="10" height="10" rx="2.5" transform="rotate(-12 42 39)" fill="#FFFFFF" opacity="0.52" />
          <rect x="49" y="38" width="9" height="9" rx="2.2" transform="rotate(14 53.5 42.5)" fill="#FFFFFF" opacity="0.46" />
          <rect x="41" y="51" width="9" height="9" rx="2.2" transform="rotate(8 45.5 55.5)" fill="#FFFFFF" opacity="0.34" />
          {/* Fizz bubbles */}
          <circle cx="43" cy="69" r="1.5" fill="#FFF3D6" opacity="0.7" />
          <circle cx="52" cy="63" r="1.2" fill="#FFF3D6" opacity="0.65" />
          <circle cx="47" cy="75" r="1.1" fill="#FFF3D6" opacity="0.6" />
          {/* Glass sheen */}
          <path d="M33 27 H40 L38 78 H34 Z" fill={`url(#${gid('glass-sheen')})`} />
          <ellipse cx="48" cy="24" rx="19" ry="3.4" fill="none" stroke="#CBD5E1" strokeWidth="1.2" />
        </svg>
      );

    case 'redbull':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id={gid('rb-blue')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#083B78" />
              <stop offset="32%" stopColor="#1D6ED8" />
              <stop offset="68%" stopColor="#0D47A1" />
              <stop offset="100%" stopColor="#062854" />
            </linearGradient>
            <linearGradient id={gid('rb-silver')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#CBD5E1" />
              <stop offset="36%" stopColor="#FFFFFF" />
              <stop offset="72%" stopColor="#CBD5E1" />
              <stop offset="100%" stopColor="#94A3B8" />
            </linearGradient>
          </defs>
          <ellipse cx="48" cy="84" rx="19" ry="4.2" fill="#14243D" opacity="0.12" />
          {/* Can body */}
          <rect x="33" y="16" width="30" height="66" rx="4" fill={`url(#${gid('rb-silver')})`} stroke="#CBD5E1" strokeWidth="0.9" />
          {/* Diagonal blue-silver energy panels */}
          <path d="M33 17 H48 V81 H33 Z" fill={`url(#${gid('rb-blue')})`} opacity="0.92" />
          <path d="M48 34 L63 22 V66 L48 78 Z" fill={`url(#${gid('rb-blue')})`} opacity="0.9" />
          {/* Gold sun & energy burst */}
          <circle cx="48" cy="48" r="8.2" fill="#FACC15" />
          <path d="M38 49 Q45 43 50 48 Q45 50 38 49 Z" fill="#DC2626" />
          <path d="M58 47 Q51 42 47 47 Q52 49 58 47 Z" fill="#DC2626" />
          {/* Metallic rims */}
          <rect x="34" y="13" width="28" height="5" rx="2.5" fill={`url(#${gid('rb-silver')})`} stroke="#94A3B8" strokeWidth="0.8" />
          <ellipse cx="48" cy="81.5" rx="14.5" ry="2.6" fill="#94A3B8" opacity="0.65" />
          {/* Highlight */}
          <rect x="37" y="18" width="4" height="60" rx="2" fill="#FFFFFF" opacity="0.28" />
        </svg>
      );

    case 'amul_cool':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id={gid('amul-body')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1D75BD" />
              <stop offset="48%" stopColor="#3B9AE1" />
              <stop offset="100%" stopColor="#155A96" />
            </linearGradient>
            <linearGradient id={gid('amul-side')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#D9ECFA" />
              <stop offset="100%" stopColor="#A9D1F0" />
            </linearGradient>
          </defs>
          <ellipse cx="48" cy="84" rx="21" ry="4.5" fill="#14243D" opacity="0.11" />
          {/* Carton top folded gable */}
          <path d="M31 28 L42 15 H58 L67 28 Z" fill="#E8F4FD" stroke="#B7D7F0" strokeWidth="1" />
          <path d="M42 15 L48 28 H31 Z" fill="#3B9AE1" />
          <rect x="49" y="11" width="9" height="5" rx="2" fill="#FFFFFF" stroke="#B7D7F0" strokeWidth="0.9" />
          {/* Front & side panels */}
          <path d="M31 28 H54 V82 H31 Z" fill={`url(#${gid('amul-body')})`} />
          <path d="M54 28 H67 V80 L54 82 Z" fill={`url(#${gid('amul-side')})`} stroke="#B7D7F0" strokeWidth="0.8" />
          {/* Creamy splash wave */}
          <path d="M31 59 Q40 50 47 56 T54 55 V82 H31 Z" fill="#FFFFFF" opacity="0.92" />
          <ellipse cx="42.5" cy="42" rx="8.5" ry="6" fill="#FFFFFF" opacity="0.95" />
          <circle cx="42.5" cy="42" r="3.4" fill="#1D75BD" opacity="0.22" />
          {/* Accent ribbon */}
          <rect x="34" y="65" width="16" height="4" rx="2" fill="#2563EB" opacity="0.2" />
          <path d="M56 36 H65 V73 H56 Z" fill="#1D75BD" opacity="0.14" rx="1" />
          {/* Gloss */}
          <rect x="33" y="30" width="3.5" height="48" rx="1.5" fill="#FFFFFF" opacity="0.22" />
        </svg>
      );

    case 'hell':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id={gid('hell-body')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7F1D1D" />
              <stop offset="35%" stopColor="#DC2626" />
              <stop offset="70%" stopColor="#991B1B" />
              <stop offset="100%" stopColor="#1F2937" />
            </linearGradient>
          </defs>
          <ellipse cx="48" cy="84" rx="19" ry="4.2" fill="#14243D" opacity="0.12" />
          <rect x="33" y="16" width="30" height="66" rx="4" fill={`url(#${gid('hell-body')})`} />
          <rect x="33" y="16" width="30" height="22" rx="4" fill="#111827" opacity="0.88" />
          <path d="M48 34 L54 48 H49 L52 62 L41 46 H46 Z" fill="#FDE047" />
          <rect x="34" y="13" width="28" height="5" rx="2.5" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="0.8" />
          <rect x="37" y="18" width="4" height="60" rx="2" fill="#FFFFFF" opacity="0.2" />
        </svg>
      );

    case 'cola':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id={gid('cola-liq')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6D2E16" />
              <stop offset="48%" stopColor="#3B150A" />
              <stop offset="100%" stopColor="#1C0905" />
            </linearGradient>
            <linearGradient id={gid('cola-sheen')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          <ellipse cx="48" cy="84" rx="21" ry="4.5" fill="#14243D" opacity="0.12" />
          {/* Tall tumbler */}
          <path d="M29 22 H67 L61 81 Q60.5 84 57 84 H39 Q35.5 84 35 81 Z" fill="#F3F6FA" stroke="#CBD5E1" strokeWidth="1.2" />
          <path d="M31.5 28 H64.5 L59.4 79.5 Q59 81.5 56.5 81.5 H39.5 Q37 81.5 36.6 79.5 Z" fill={`url(#${gid('cola-liq')})`} />
          {/* Foam crown */}
          <ellipse cx="48" cy="28" rx="16.5" ry="3.4" fill="#E8C9A9" opacity="0.92" />
          <ellipse cx="48" cy="27.2" rx="14.5" ry="2.2" fill="#FFF7ED" opacity="0.7" />
          {/* Glossy ice cubes */}
          <rect x="37" y="31" width="10" height="10" rx="2.5" transform="rotate(-14 42 36)" fill="#FFFFFF" opacity="0.38" />
          <rect x="49" y="34" width="9.5" height="9.5" rx="2.5" transform="rotate(15 53.5 38.5)" fill="#FFFFFF" opacity="0.34" />
          <rect x="42" y="45" width="9" height="9" rx="2.2" transform="rotate(6 46.5 49.5)" fill="#FFFFFF" opacity="0.22" />
          {/* Bubbles & sheen */}
          <circle cx="43" cy="65" r="1.3" fill="#FDE8CE" opacity="0.6" />
          <circle cx="52" cy="58" r="1.1" fill="#FDE8CE" opacity="0.55" />
          <circle cx="48" cy="72" r="1" fill="#FDE8CE" opacity="0.5" />
          <path d="M33 25 H40 L38 78 H34 Z" fill={`url(#${gid('cola-sheen')})`} />
          <ellipse cx="48" cy="22" rx="19" ry="3.3" fill="none" stroke="#CBD5E1" strokeWidth="1.2" />
        </svg>
      );

    case 'water':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id={gid('water-body')} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#BAE6FD" />
              <stop offset="40%" stopColor="#F0F9FF" />
              <stop offset="78%" stopColor="#7DD3FC" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <ellipse cx="48" cy="84" rx="18" ry="4" fill="#14243D" opacity="0.1" />
          {/* Cap & neck */}
          <rect x="41.5" y="10" width="13" height="7" rx="2" fill="#0284C7" />
          <rect x="42.5" y="17" width="11" height="6" rx="1.5" fill="#E0F2FE" stroke="#7DD3FC" strokeWidth="0.9" />
          {/* Bottle body */}
          <path d="M42.5 23 C36 27 33 32 33 39 V78 Q33 83 38 83 H58 Q63 83 63 78 V39 C63 32 60 27 53.5 23 Z" fill={`url(#${gid('water-body')})`} stroke="#7DD3FC" strokeWidth="1" />
          {/* Minimal wave band */}
          <rect x="33.5" y="45" width="29" height="16" fill="#0EA5E9" opacity="0.26" />
          <path d="M33.5 52 Q42 47 48 52 T62.5 52 V61 H33.5 Z" fill="#0284C7" opacity="0.24" />
          {/* Highlights */}
          <rect x="37" y="34" width="3.5" height="42" rx="1.8" fill="#FFFFFF" opacity="0.7" />
          <circle cx="55" cy="36" r="1.6" fill="#FFFFFF" opacity="0.85" />
          <circle cx="56" cy="68" r="1.4" fill="#FFFFFF" opacity="0.75" />
        </svg>
      );

    case 'fries':
    case 'peri_fries': {
      const isPeri = variant === 'peri_fries';
      const fryA = isPeri ? '#F97316' : '#FACC15';
      const fryB = isPeri ? '#EA580C' : '#F59E0B';
      const fryC = isPeri ? '#FB923C' : '#FDE047';
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          <ellipse cx="48" cy="84" rx="22" ry="4.5" fill="#14243D" opacity="0.14" />
          {/* Fries fanning out */}
          <rect x="29" y="21" width="7" height="35" rx="2" transform="rotate(-14 32 38)" fill={fryB} />
          <rect x="35" y="16" width="7.2" height="40" rx="2" transform="rotate(-6 38 36)" fill={fryC} />
          <rect x="42" y="14" width="7.2" height="42" rx="2" transform="rotate(2 45 35)" fill={fryA} />
          <rect x="49" y="17" width="7.2" height="39" rx="2" transform="rotate(7 52 36)" fill={fryC} />
          <rect x="56" y="20" width="7" height="35" rx="2" transform="rotate(14 59 37)" fill={fryB} />
          <rect x="33" y="26" width="6.5" height="30" rx="2" transform="rotate(-9 36 41)" fill={fryA} />
          <rect x="52" y="25" width="6.5" height="31" rx="2" transform="rotate(10 55 40)" fill={fryA} />
          {isPeri && (
            <>
              <circle cx="38" cy="24" r="1.4" fill="#991B1B" />
              <circle cx="46" cy="20" r="1.2" fill="#B91C1C" />
              <circle cx="54" cy="26" r="1.3" fill="#991B1B" />
              <circle cx="42" cy="31" r="1.2" fill="#7F1D1D" />
              <circle cx="50" cy="34" r="1.2" fill="#B91C1C" />
              <circle cx="60" cy="32" r="1.1" fill="#7F1D1D" />
            </>
          )}
          {/* Matte black carton */}
          <path d="M27 42 Q48 49 69 42 L62 80 Q61 83 58 83 H38 Q35 83 34 80 Z" fill="#1F2937" />
          <path d="M27 42 Q48 49 69 42 L67 49 Q48 56 29 49 Z" fill="#374151" opacity="0.7" />
          <path d="M31 50 L36 79 H41 L37 51 Z" fill="#FFFFFF" opacity="0.06" />
        </svg>
      );
    }

    case 'sandwich':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          <ellipse cx="48" cy="80" rx="28" ry="5" fill="#14243D" opacity="0.12" />
          {/* Back triangle */}
          <path d="M22 65 L52 24 L76 65 Z" fill="#FDE68A" stroke="#D97706" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M26 62 L52 30 L72 62 Z" fill="#FEF3C7" />
          {/* Front stacked triangle */}
          <path d="M18 71 L48 32 L78 71 Z" fill="#FBBF24" stroke="#B45309" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M23 68 L48 38 L73 68 Z" fill="#FFFBEB" />
          {/* Filling bands */}
          <path d="M20 71 H76 L74 75 H22 Z" fill="#16A34A" />
          <path d="M22 75 H74 L72 78 H24 Z" fill="#FACC15" />
          <line x1="36" y1="53" x2="54" y2="53" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" opacity="0.5" />
          <line x1="31" y1="61" x2="61" y2="61" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" opacity="0.45" />
        </svg>
      );

    case 'maggi':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          <ellipse cx="48" cy="81" rx="26" ry="5" fill="#14243D" opacity="0.12" />
          {/* Steam */}
          <path d="M38 34 Q35 28 39 22" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
          <path d="M48 32 Q45 25 49 18" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
          <path d="M58 34 Q55 28 59 22" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
          {/* Noodles mound */}
          <ellipse cx="48" cy="48" rx="25" ry="11" fill="#F59E0B" />
          <path d="M28 47 Q35 38 42 47 T56 47 T68 46" fill="none" stroke="#FEF08A" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M31 51 Q39 43 47 51 T64 50" fill="none" stroke="#FDE047" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="44" cy="44" r="2" fill="#16A34A" />
          <circle cx="56" cy="45" r="1.8" fill="#DC2626" />
          {/* Bowl */}
          <path d="M20 48 H76 C75 68 65 78 48 78 C31 78 21 68 20 48 Z" fill="#1E293B" />
          <ellipse cx="48" cy="48" rx="28" ry="6" fill="none" stroke="#475569" strokeWidth="1.5" />
          <rect x="34" y="76" width="28" height="4" rx="2" fill="#0F172A" />
        </svg>
      );

    case 'cold_coffee':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          <defs>
            <linearGradient id={gid('cc-liq')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#B6855D" />
              <stop offset="55%" stopColor="#85512D" />
              <stop offset="100%" stopColor="#563119" />
            </linearGradient>
          </defs>
          <ellipse cx="48" cy="84" rx="20" ry="4.5" fill="#14243D" opacity="0.12" />
          {/* Straw */}
          <rect x="53" y="8" width="4" height="32" rx="2" transform="rotate(14 55 24)" fill="#14243D" />
          {/* Glass */}
          <path d="M31 28 H65 L60 80 Q59.5 83 56 83 H40 Q36.5 83 36 80 Z" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.2" />
          <path d="M33 34 H63 L58.5 78.5 Q58 80.5 55.5 80.5 H40.5 Q38 80.5 37.5 78.5 Z" fill={`url(#${gid('cc-liq')})`} />
          {/* Froth dome */}
          <path d="M32 34 C34 21 62 21 64 34 Z" fill="#FFF7ED" stroke="#E7D6C4" strokeWidth="1" />
          {/* Chocolate drizzle */}
          <path d="M38 29 Q43 34 48 27 T58 31" fill="none" stroke="#451A03" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M34 42 Q41 48 48 41 T62 45" fill="none" stroke="#451A03" strokeWidth="1.8" opacity="0.45" />
          <rect x="35" y="37" width="3.5" height="39" rx="1.5" fill="#FFFFFF" opacity="0.3" />
        </svg>
      );

    case 'nachos':
      return (
        <svg viewBox="0 0 96 96" className="w-full h-full" aria-hidden="true">
          <ellipse cx="48" cy="80" rx="28" ry="5" fill="#14243D" opacity="0.12" />
          {/* Tortilla chips */}
          <path d="M25 56 L36 28 L49 52 Z" fill="#F59E0B" stroke="#D97706" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M40 54 L53 23 L66 52 Z" fill="#FBBF24" stroke="#D97706" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M51 56 L66 31 L76 58 Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M20 58 L28 38 L42 58 Z" fill="#FCD34D" stroke="#D97706" strokeWidth="1.2" strokeLinejoin="round" />
          {/* Cheese & salsa */}
          <path d="M34 46 Q42 54 48 45 T62 49" fill="none" stroke="#FEF08A" strokeWidth="4" strokeLinecap="round" />
          <circle cx="44" cy="43" r="3" fill="#DC2626" />
          <circle cx="56" cy="46" r="2.8" fill="#16A34A" />
          <circle cx="51" cy="39" r="2.2" fill="#DC2626" />
          {/* Bowl */}
          <path d="M20 54 H76 C74 71 64 78 48 78 C32 78 22 71 20 54 Z" fill="#1E293B" />
          <rect x="34" y="76" width="28" height="3.8" rx="1.9" fill="#0F172A" />
        </svg>
      );

    default:
      return null;
  }
};

const BUNDLED_CAFE_PHOTOS: Partial<Record<ArtVariant, string>> = {
  cola: '/images/cafe/cola.jpg',
  sandwich: '/images/cafe/veg-sandwich.jpg',
};

export const CafeProductArt: React.FC<CafeProductArtProps> = ({
  id,
  name,
  category,
  imageUrl,
  size = 'md',
  className = '',
}) => {
  const variant = detectArtVariant(id, name);
  const frameClass =
    size === 'sm'
      ? 'w-12 h-12 rounded-[12px] p-0.5'
      : 'w-[68px] h-[68px] rounded-[14px] p-0.5';

  const resolvedSrc = imageUrl || BUNDLED_CAFE_PHOTOS[variant];
  if (resolvedSrc) {
    return (
      <div
        className={`${frameClass} bg-[#FFFFFF] flex items-center justify-center overflow-hidden shrink-0 ${className}`}
      >
        <img
          src={resolvedSrc}
          alt={name}
          className="w-full h-full object-contain rounded-[10px]"
          loading="lazy"
        />
      </div>
    );
  }

  if (variant !== 'fallback') {
    return (
      <div
        className={`${frameClass} bg-[#FFFFFF] flex items-center justify-center overflow-hidden shrink-0 ${className}`}
      >
        <ProductSvg variant={variant} />
      </div>
    );
  }

  const Icon =
    category === 'coffee'
      ? Coffee
      : category === 'beverages' || category === 'shakes'
      ? CupSoda
      : category === 'sandwiches'
      ? Sandwich
      : UtensilsCrossed;

  return (
    <div
      className={`${frameClass} bg-[#E5EFFD]/70 border border-[#DCE5F2] text-[#083B78] flex items-center justify-center shrink-0 ${className}`}
    >
      <Icon className={size === 'sm' ? 'w-5 h-5' : 'w-7 h-7'} aria-hidden="true" />
    </div>
  );
};
