// api to reveal a question

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
    req: Request,
    ctx: { params: Promise<{ gameId: string }> }
) {
    const { gameId } = await ctx.params;
    const gid = Number(gameId);
    const body = await req.json().catch(() => null);
    const questionId = Number(body?.questionId);

    if (!Number.isFinite(gid) || !Number.isFinite(questionId)) {
        return NextResponse.json({ error: "Invalid ids" }, { status: 400 });
    }

    const game = await prisma.game.findUnique({ where: {id: gid}});
    if (!game) return NextResponse.json({ error: "Game not found"}, {status: 404});

    if (game.currentQuestionId !== null) {
        return NextResponse.json({ error: "A question is already active"}, { status: 409 });
    }

    const gq = await prisma.gameQuestion.findUnique({
        where: {gameId_questionId: {gameId: gid, questionId} },
    });

    if (!gq) return NextResponse.json({ error: "GameQuestion not found"}, {status: 404});
    if (gq.status === "USED") return NextResponse.json({ error: "Already used" }, { status: 409});

    await prisma.gameQuestion.update({
        where: {id: gq.id},
        data: {
            status: "REVEALED",
            selectedByPlayerId: game.currentPlayerId,
            lockedAt: new Date(),
            timerEndsAt: new Date(Date.now() + 30_000),
        },
    });

    await prisma.game.update({
        where: { id: gid },
        data: { currentQuestionId: questionId},
    });

    return NextResponse.json({ ok: true });
}
