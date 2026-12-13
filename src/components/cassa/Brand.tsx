import { Link } from "@tanstack/react-router";

export function Brand({ linked = false }: { linked?: boolean }) {
  const content = (
    <>
      <img
        src="/vagabondo-logo.png"
        alt="Vagabondo — la compagnia dei viaggiatori"
        className="h-12 w-auto"
      />
      <span
        className="text-[24px] font-extrabold uppercase leading-tight tracking-tight text-heading"
        style={{ fontFamily: "Arial, sans-serif" }}
      >
        Cassa Comune
      </span>
    </>
  );
  return linked ? (
    <Link to="/" className="flex items-center gap-3" aria-label="I tuoi viaggi">
      {content}
    </Link>
  ) : (
    <div className="flex items-center gap-3">{content}</div>
  );
}
