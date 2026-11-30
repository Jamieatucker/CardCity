import Link from "next/link";

export default function NotFound() {
  return (
    <section className="panel">
      <h1>That table is not on the floor.</h1>
      <Link className="btn btn-primary" href="/">
        Back to the lobby
      </Link>
    </section>
  );
}
