// score and turn logic

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isCorrectAnswer } from "@/lib/answer";

export async function POST(
    req: Request,
    ctx: { params: Promise<{ gameId: string }> }
) {
    const { gameId } = await ctx.params;
    const gid = Number(gameId);
    const body = await req.json().catch(() => null);
    const answerText = String(body?.answer ?? "").trim();

    const questionId = Number(body?.questionId);
    const playerId = Number(body?.playerId);

    if (![gid, questionId, playerId].every(Number.isFinite)) {
        return NextResponse.json({error: "Invalid ids"}, { status: 400 });
    }

    if (!answerText) {
        return NextResponse.json({ error: "Answer is required" }, { status: 400 });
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

    if (gq.status === "USED") {
        return NextResponse.json({ error: "Already used" }, { status: 409 });
    }

    const question = await prisma.question.findUnique({
        where: {id: questionId},
        select: {value: true, answer: true}
    });

    if (!question) return NextResponse.json({ error: "Question not found"}, {status: 404});

    const now = new Date();
    const timedOut = gq.timerEndsAt ? now > gq.timerEndsAt : false;
    const correct = !timedOut && isCorrectAnswer(answerText, question.answer);

    if(game.currentQuestionId !== questionId) {
        return NextResponse.json({ error: "Not the active question" }, { status: 409 });
    }


    // helper to award points and close the question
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
            });

            return { ok: true, phase: "STEAL", nextPlayerId: game.currentPlayerId };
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
            const chooserId = gq.selectedByPlayerId;
            if (!chooserId) {
            return NextResponse.json({ error: "Missing selectedByPlayerId"}, {status: 500});
            }

            await prisma.gameQuestion.update({
                where: { id: gq.id },
                data: { status: "USED", stealAttemptByPlayerId: playerId}
            });

            await prisma.game.update({
                where: {id: gid },
                data: { currentQuestionId: null, currentPlayerId: chooserId },
            });

            return NextResponse.json({ ok: true, nextPlayerId: chooserId });
        }
    }

    return NextResponse.json({ error: "Question not in answerable state"}, {status: 409});
}
