type Props = { go: (screen: "civics") => void };

export function Home({ go }: Props) {
  return (
    <main className="screen">
      <h1>Citizenship Prep</h1>
      <p className="bn">নাগরিকত্ব পরীক্ষার প্রস্তুতি</p>
      <button className="primary" onClick={() => go("civics")}>Civics Study</button>
      <p className="muted">Reading, writing, and mock interview are coming next.</p>
    </main>
  );
}
