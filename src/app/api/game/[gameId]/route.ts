// GET request for fetching game state and board

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
    _: Request,
    ctx: { params: Promise<{ gameId: string }> }
) {
    const { gameId } = await ctx.params;
    const gid = Number(gameId);
    if (!Number.isFinite(gid)) {
        return NextResponse.json({ error: "Invalid gameId" }, { status: 400 });
    }

    const game = await prisma.game.findUnique({
        where: {id: gid },
        include: {
            players: {orderBy: {turnOrder: "asc"}}
        },
    });
    if (!game) return NextResponse.json({ error: "Game not found" }, {status: 404});

    const categories = await prisma.category.findMany({
        orderBy: {id: "asc"},
        include: {
            questions: {
                orderBy: {value: "asc"},
                select: {id: true, value: true, prompt: true,}
            },
        },
    });

    const gq = await prisma.gameQuestion.findMany({
        where: { gameId: gid },
        select: {questionId: true, status: true, awardedToPlayerId: true, timerEndsAt: true, lockedAt: true },
    });

    const statusByQuestionId = new Map(gq.map((x) => [x.questionId, x]));

    return NextResponse.json({
        game, 
        categories: categories.map((c) => ({
            id: c.id,
            name: c.name,
            questions: c.questions.map((q) => {
                const row = statusByQuestionId.get(q.id);
                return {
                    ...q,
                    gameStatus: row?.status ?? "AVAILABLE",
                    timerEndsAt: row?.timerEndsAt ?? null,
                    lockedAt: row?.lockedAt ?? null,
                };
            }),
        })),
    });
}
