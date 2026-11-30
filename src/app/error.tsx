"use client";

export default function TableError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <section className="panel">
      <h1>The table glitched.</h1>
      <p>{error.message} Your saved wallet is still in this browser.</p>
      <button type="button" className="btn btn-primary" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
