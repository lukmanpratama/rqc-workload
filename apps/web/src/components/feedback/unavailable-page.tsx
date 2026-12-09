export function UnavailablePage({ title, note }: { title: string; note: string }) {
  return (
    <section>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-muted mt-2">{note}</p>
    </section>
  );
}
