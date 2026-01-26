"use client";

import { useEffect, useState, useMemo } from "react";

type GamePlayer = {
  id: number;
  name: string;
  score: number;
  turnOrder: number;
};

type Game = {
  id: number;
  currentPlayerId: number;
  currentQuestionId: number | null;
  players: GamePlayer[];
};

type BoardQuestion = {
  id: number;
  value: number;
  prompt: string;
  gameStatus: "AVAILABLE" | "STEAL" | "USED" | "REVEALED";
  timerEndsAt: string | null;
  lockedAt: string | null;
};

type Category = { id: number; name: string; questions: BoardQuestion[] };
type GameStateResponse = { game: Game; categories: Category[] };

export default function GameClient() {
  const [player1, setPlayer1] = useState("Player 1");
  const [player2, setPlayer2] = useState("Player 2");
  const [gameId, setGameId] = useState<number | null>(null);
  const [data, setData] = useState<GameStateResponse | null>(null);
  const [selectedQ, setSelectedQ] = useState<BoardQuestion | null>(null);
  const [loading, setLoading] = useState(false);

  const [remaining, setRemaining] = useState<number | null>(null);
  const [answerText, setAnswerText] = useState("");

  const currentPlayer = useMemo(() => {
    if (!data) return null;
    return data.game.players.find((p) => p.id === data.game.currentPlayerId) ?? null;
  }, [data]);

  const activeQuestion = useMemo(() => {
    if (!data?.game.currentQuestionId) return null;
    for (const c of data.categories) {
      const q = c.questions.find((x) => x.id === data.game.currentQuestionId);
      if (q) return q;
    }
    return null;
  }, [data]);

  const phase = useMemo(() => {
    if (!data?.game.currentQuestionId) return "SELECT" as const;
    return activeQuestion?.gameStatus === "STEAL" ? ("STEAL" as const) : ("ANSWER" as const);
  }, [data?.game.currentQuestionId, activeQuestion?.gameStatus]);

  const stealer = useMemo(() => {
    if (!data) return null;
    return data.game.players.find((p) => p.id !== data.game.currentPlayerId) ?? null;
  }, [data]);

  async function refresh(gid: number) {
    const res = await fetch(`/api/game/${gid}`, { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to load game");
    const json = (await res.json()) as GameStateResponse;
    setData(json);

    // Keep selectedQ in sync with server (source of truth)
    const cq = json.game.currentQuestionId;
    if (!cq) {
      setSelectedQ(null);
      return;
    }
    for (const c of json.categories) {
      const q = c.questions.find((x) => x.id === cq);
      if (q) {
        setSelectedQ(q);
        return;
      }
    }
  }

  async function createGame() {
    setLoading(true);
    try {
      const res = await fetch("/api/game", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ player1, player2 }),
      });
      if (!res.ok) throw new Error("Failed to create game");
      const json = await res.json();
      const gid = Number(json.gameId);
      setGameId(gid);
      await refresh(gid);
    } finally {
      setLoading(false);
    }
  }

  async function selectQuestion(q: BoardQuestion) {
    if (!gameId) return;
    if (q.gameStatus === "USED") return;
    if (data?.game.currentQuestionId !== null) return; // don't allow selecting while a question is active

    await fetch(`/api/game/${gameId}/select`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: q.id }),
    });

    await refresh(gameId);
    setAnswerText(""); // reset input when a new question is opened
  }

  async function submitAnswer(answeringPlayerId: number) {
    if (!gameId || !selectedQ) return;
    if (!answerText.trim()) return;

    await fetch(`/api/game/${gameId}/answer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        questionId: selectedQ.id,
        playerId: answeringPlayerId,
        answer: answerText,
      }),
    });

    setAnswerText("");
    await refresh(gameId);
  }

  // Polling: only while a question is active
  useEffect(() => {
    if (!gameId || !data?.game.currentQuestionId) return;

    const interval = setInterval(() => {
      refresh(gameId);
    }, 1000);

    return () => clearInterval(interval);
  }, [gameId, data?.game.currentQuestionId]);

  // Timer display derived from server timerEndsAt
  useEffect(() => {
    if (!data?.game.currentQuestionId) {
      setRemaining(null);
      return;
    }

    const q = activeQuestion;
    const timerEndsAt = q?.timerEndsAt ?? null;
    if (!timerEndsAt) {
      setRemaining(null);
      return;
    }

    const tick = () => {
      const ms = new Date(timerEndsAt).getTime() - Date.now();
      setRemaining(Math.max(0, Math.ceil(ms / 1000)));
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [data?.game.currentQuestionId, activeQuestion?.timerEndsAt]);

  if (!gameId || !data) {
    return (
      <div className="mx-auto max-w-xl space-y-4 p-6">
        <h1 className="text-2xl font-semibold">Jeopardy</h1>
        <div className="space-y-3 rounded-lg border p-4">
          <div className="space-y-2">
            <label className="block text-sm font-medium">Player 1</label>
            <input className="w-full rounded-md border px-3 py-2" value={player1} onChange={(e) => setPlayer1(e.target.value)} />
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-medium">Player 2</label>
            <input className="w-full rounded-md border px-3 py-2" value={player2} onChange={(e) => setPlayer2(e.target.value)} />
          </div>
          <button className="w-full rounded-md bg-black px-4 py-2 text-white disabled:opacity-50" onClick={createGame} disabled={loading}>
            {loading ? "Creating" : "Start New Game"}
          </button>
        </div>
      </div>
    );
  }

  const questionActive = data.game.currentQuestionId !== null;

  return (
    <div className="min-h-screen p-6">
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h1 className="text-2xl font-semibold">Game #{gameId}</h1>

          <div className="flex flex-wrap gap-3">
            {data.game.players.map((p) => (
              <div key={p.id} className={`rounded-lg border px-4 py-2 ${p.id === data.game.currentPlayerId ? "border-black" : ""}`}>
                <div className="text-sm font-medium">{p.name}</div>
                <div className="text-lg font-semibold">{p.score}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="text-sm">
          Current chooser: <span className="font-semibold">{currentPlayer?.name ?? "—"}</span>
        </div>

        <div className="rounded-md border p-3 text-sm">
          {phase === "SELECT" && (
            <div>
              <span className="font-semibold">Phase:</span> Select a question —{" "}
              <span className="font-semibold">{currentPlayer?.name ?? "—"}</span> chooses.
            </div>
          )}
          {phase === "ANSWER" && (
            <div>
              <span className="font-semibold">Phase:</span> Answer —{" "}
              <span className="font-semibold">{currentPlayer?.name ?? "—"}</span> must answer now.
            </div>
          )}
          {phase === "STEAL" && (
            <div>
              <span className="font-semibold">Phase:</span> Steal —{" "}
              <span className="font-semibold">{stealer?.name ?? "—"}</span> can attempt the steal.
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          {data.categories.map((c) => (
            <div key={c.id} className="rounded-lg border">
              <div className="border-b p-3 text-center font-semibold">{c.name}</div>
              <div className="divide-y">
                {c.questions.map((q) => (
                  <button
                    key={q.id}
                    className={`w-full p-4 text-center font-bold ${
                      q.gameStatus === "USED" || questionActive
                        ? "cursor-not-allowed text-gray-400 line-through"
                        : "hover:bg-gray-50"
                    }`}
                    onClick={() => selectQuestion(q)}
                    disabled={q.gameStatus === "USED" || questionActive}
                    title={q.gameStatus === "USED" ? "Used" : questionActive ? "Finish current question first" : "Select"}
                  >
                    {q.value}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Modal */}
        {selectedQ && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-xl space-y-4 rounded-lg bg-white p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-sm text-gray-600">Value</div>
                  <div className="text-xl font-semibold">{selectedQ.value}</div>
                </div>
                <button className="rounded-md border px-3 py-1 text-sm" onClick={() => setSelectedQ(null)}>
                  Close
                </button>
              </div>

              <div className="rounded-md border p-4 text-lg">{selectedQ.prompt}</div>

              {remaining !== null && <div className="text-sm font-medium">Time left: {remaining}s</div>}

              <div className="space-y-2">
                <div className="text-sm font-medium">Submit Answer</div>

                <input
                  className="w-full rounded-md border px-3 py-2"
                  placeholder={phase === "STEAL" ? "Stealer types answer..." : "Type answer here..."}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                />

                {phase === "ANSWER" && (
                  <button
                    className="rounded-md bg-black px-4 py-2 text-white disabled:opacity-50"
                    onClick={() => submitAnswer(data.game.currentPlayerId)}
                    disabled={!answerText.trim()}
                  >
                    {currentPlayer?.name ?? "Current"} Submit
                  </button>
                )}

                {phase === "STEAL" && stealer && (
                  <button
                    className="rounded-md bg-black px-4 py-2 text-white disabled:opacity-50"
                    onClick={() => submitAnswer(stealer.id)}
                    disabled={!answerText.trim()}
                  >
                    {stealer.name} Submit Steal
                  </button>
                )}

                <div className="text-xs text-gray-600">
                  The server validates answers. Buttons are enabled only for the player allowed to answer in the current phase.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
