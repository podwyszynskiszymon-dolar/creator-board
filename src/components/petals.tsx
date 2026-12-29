/**
 * Four large petals (the app's corner shape) as a quiet pattern on crimson
 * areas: the signed-out pages and the dashboard's top (`wide`: petals on the right). Decoration only. It fills its box and crops
 * itself ("slice").
 */
const PETAL = "M46 0H96a4 4 0 0 1 4 4V54a46 46 0 0 1-46 46H4a4 4 0 0 1-4-4V46A46 46 0 0 1 46 0Z";

export function Petals({ wide = false }: { wide?: boolean }) {
  return (
    <svg
      viewBox={wide ? "-400 8 612 75" : "0 0 212 212"}
      preserveAspectRatio="xMaxYMid slice"
      fill="currentColor"
      aria-hidden="true"
      className="absolute inset-0 -z-10 size-full text-white/10"
    >
      <path d={PETAL} />
      <path d={PETAL} transform="translate(212 0) scale(-1 1)" opacity="0.6" />
      <path d={PETAL} transform="translate(0 212) scale(1 -1)" opacity="0.6" />
      <path d={PETAL} transform="translate(112 112)" />
    </svg>
  );
}
