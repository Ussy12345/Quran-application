export default function Logo({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
      <path d="M256 70c-38 44-104 66-104 150 0 42 22 74 50 94v40h108v-40c28-20 50-52 50-94 0-84-66-106-104-150z" fill="none" stroke="#D4AF67" strokeWidth="14" strokeLinejoin="round" />
      <path d="M130 360c40-18 86-18 126 8 40-26 86-26 126-8v50c-40-14-86-12-126 12-40-24-86-26-126-12z" fill="none" stroke="#D4AF67" strokeWidth="14" strokeLinejoin="round" />
    </svg>
  )
}
