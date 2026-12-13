export function Loading({ label = "Caricamento…" }: { label?: string }) {
  return (
    <div className="mx-4 my-8 text-center text-sm text-muted-foreground" role="status">
      {label}
    </div>
  );
}
