import Link from "next/link";

export default function NotFound() {
  return (
    <div className="content" style={{ paddingTop: 80 }}>
      <div className="empty-state">
        <h1 style={{ marginTop: 0, fontSize: 22 }}>Page not found</h1>
        <p>That page does not exist, or you do not have access to it.</p>
        <Link className="btn" href="/">
          Back to the wiki
        </Link>
      </div>
    </div>
  );
}
