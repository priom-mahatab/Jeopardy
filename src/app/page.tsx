type BoardResponse = {
  categories: Array<{
    id: number;
    name: string;
    questions: Array<{
      id: number;
      value: number;
      prompt: string;
      isUsed: boolean;
    }>;
  }>;
};

async function getBoard(): Promise<BoardResponse> {
  const res = await fetch("http://localhost:3000/api/board", { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to load board");
  return res.json();
}

export default async function HomePage() {
  const data = await getBoard();
  return (
    <main className="min-h-screen p-6">
      <div className="mx-auto max-w-6xl space-y-4">
        <h1 className="text-2xl font-semibold">Jeopardy (Day 1 Board)</h1>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          {data.categories.map((c) => (
            <div key={c.id} className="rounded-lg border">
              <div className="border-b p-3 text-center font-semibold">
                {c.name}
              </div>

              <div className="divide-y">
                {c.questions.map((q) => (
                  <div
                    key={q.id}
                    className={`p-4 text-center font-bold ${
                      q.isUsed ? "text-gray-400 line-through" : ""
                    }`}
                    title={q.prompt}
                  >
                    {q.value}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <p className="text-sm text-gray-600">
          Tip: Hover a value to see the prompt (temporary for Day 1).
        </p>
      </div>
    </main>
  );

}