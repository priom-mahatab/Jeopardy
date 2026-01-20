// score and turn logic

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
    const playerId = Number(body?.playerId);
    const correct = Boolean(body?.correct);

    if (![gid, questionId, playerId].every(Number.isFinite)) {
        return NextResponse.json({error: "Invalid ids"}, { status: 400 });
    }

    const game = await prisma.game.findUnique({
        where: {id: gid},
        include: {players: {orderBy: {turnOrder: "asc"}}}
    });

    if (!game) return NextResponse.json({error: "Game not found"}, {status: 404});

    const gq = await prisma.gameQuestion.findUnique({
        where: {gameId_questionId: {gameId: gid, questionId}},
    });
    
    if (!gq) return NextResponse.json({ error: "GameQuestion not found"}, {status: 404});

    const question = await prisma.question.findUnique({
        where: {id: questionId}
    });

    if (!question) return NextResponse.json({ error: "Question not found"}, {status: 404});

    const otherPlayer = game.players.find((p) => p.id !== playerId);
    if (!otherPlayer) return NextResponse.json({error: "Other player not found"}, {status: 404});

    // helper for points
    const award = async (toPlayerId: number) => {
        await prisma.gamePlayer.update({
            where: {id: toPlayerId},
            data: {
                score: {increment: question.value}
            }
        });

        await prisma.gameQuestion.update({
            where: {id: gq.id},
            data: {
                status: "USED",
                awardedToPlayerId: toPlayerId,
            },
        });

        await prisma.game.update({
            where: {id: gid},
            data: { currentQuestionId: null},
        });
    };

    // logic by phase
    if (gq.status === "REVEALED") {
        if (correct) {
            await prisma.gameQuestion.update({
                where: {id: gq.id},
                data: {firstAttemptByPlayerId: playerId}
            });

            await award(playerId);
            // correct: keep your turn
            return NextResponse.json({ ok: true , nextPlayerId: game.currentPlayerId });
        } else {
            await prisma.gameQuestion.update({
                where: {id: gq.id},
                data: {
                    status: "STEAL",
                    firstAttemptByPlayerId: playerId,
                },
            })
        }
    }

    if (gq.status === "STEAL") {
        if (correct) {
            await prisma.gameQuestion.update({
                where: {id: gq.id},
                data: {stealAttemptByPlayerId: playerId}
            });
            await award(playerId);
            // correct steal: turn switches to stealer
            await prisma.game.update({ where: {id: gid}, data: {currentPlayerId: playerId}});
            return NextResponse.json({ ok: true, nextPlayerId: playerId});
        } else {
            // failed steal
            await prisma.gameQuestion.update({
                where: { id: gq.id },
                data: { status: "USED", stealAttemptByPlayerId: playerId}
            });

            await prisma.game.update({
                where: {id: gid },
                data: { currentQuestionId: null, currentPlayerId: otherPlayer.id },
            });

            return NextResponse.json({ ok: true, nextPlayerId: otherPlayer.id });
        }
    }

    return NextResponse.json({ error: "Question not in answerable state"}, {status: 409});
}
