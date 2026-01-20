"use client";

import { useEffect, useState, useMemo } from "react";

type GamePlayer = {id: number; name: string; score: number; turnOrder: number};
type Game = {id: number; currentPlayerId: number; currentQuestionId: number | null; players: GamePlayer[] };
type BoardQuestion = {id: number; value: number; prompt: string; gameStatus: "AVAILABLE" | "STEAL" | "USED" | "REVEALED"};
type Category = { id: number; name: string; questions: BoardQuestion[]};
type GameStateResponse = { game: Game; categories: Category[]};

export default function GameClient() {
    const [player1, setPlayer1] = useState("Player 1")
    const [player2, setPlayer2] = useState("Player 2");
    const [gameId, setGameId] = useState<number | null>(null);
    const [data, setData] = useState<GameStateResponse | null>(null);
    const [selectedQ, setSelectedQ] = useState<BoardQuestion | null>(null);
    const [loading, setLoading] = useState(false);

    const currentPlayer = useMemo(() => {
        if (!data) return null;
        return data.game.players.find((p) => p.id === data.game.currentPlayerId) ?? null;
    }, [data]);

    async function refresh(gid: number) {
        const res = await fetch(`/api/game/${gid}`, { cache: "no-store"});
        if (!res.ok) throw new Error("Failed to load game");
        const json = (await res.json()) as GameStateResponse;
        setData(json);

        const cq = json.game.currentQuestionId;
        if (cq) {
            for (const c of json.categories) {
                const q = c.questions.find((x) => x.id === cq);
                if (q) setSelectedQ(q);
            }
        }
    }

    async function createGame() {
        setLoading(true);
        try {
            const res = await fetch("/api/game", {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({ player1, player2 }),
            });
            if (res.ok) throw new Error("Failed to create game");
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

        await fetch(`/api/game/${gameId}/select`, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({ questionId: q.id }),
        });

        await refresh(gameId);
        setSelectedQ(q);
    }

    async function answer(correct: boolean, answeringPlayerId: number) {
        if (!gameId || !selectedQ) return;

        await fetch(`/api/game/${gameId}/answer`, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({ questionId: selectedQ, playerId: answeringPlayerId, correct }),
        });

        await refresh(gameId);
        const latest = data;
        const g = (await (await fetch(`/api/game/${gameId}`, { cache: "no-store"})).json()) as GameStateResponse;
        setData(g);
        if (g.game.currentQuestionId === null) setSelectedQ(null);
    }

    useEffect(() => {

    }, []);

 }