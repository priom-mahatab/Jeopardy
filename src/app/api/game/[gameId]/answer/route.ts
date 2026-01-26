// score and turn logic (alternate chooser after every resolved question)

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isCorrectAnswer } from "@/lib/answer";

function nextPlayerId(
  players: { id: number; turnOrder: number }[],
  currentId: number
) {
  const ordered = [...players].sort((a, b) => a.turnOrder - b.turnOrder);
  const idx = ordered.findIndex((p) => p.id === currentId);
  if (idx === -1) return ordered[0]?.id ?? currentId;
  return ordered[(idx + 1) % ordered.length].id;
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ gameId: string }> }
) {
  const { gameId } = await ctx.params;
  const gid = Number(gameId);

  const body = await req.json().catch(() => null);
  const questionId = Number(body?.questionId);
  const playerId = Number(body?.playerId);
  const answerText = String(body?.answer ?? "").trim();

  if (![gid, questionId, playerId].every(Number.isFinite)) {
    return NextResponse.json({ error: "Invalid ids" }, { status: 400 });
  }

  if (!answerText) {
    return NextResponse.json({ error: "Answer is required" }, { status: 400 });
  }

  const game = await prisma.game.findUnique({
    where: { id: gid },
    include: { players: { orderBy: { turnOrder: "asc" } } },
  });
  if (!game) return NextResponse.json({ error: "Game not found" }, { status: 404 });

  // Enforce only answering the currently active question
  if (game.currentQuestionId !== questionId) {
    return NextResponse.json({ error: "Not the active question" }, { status: 409 });
  }

  const gq = await prisma.gameQuestion.findUnique({
    where: { gameId_questionId: { gameId: gid, questionId } },
  });
  if (!gq) {
    return NextResponse.json({ error: "GameQuestion not found" }, { status: 404 });
  }
  if (gq.status === "USED") {
    return NextResponse.json({ error: "Already used" }, { status: 409 });
  }

  const question = await prisma.question.findUnique({
    where: { id: questionId },
    select: { value: true, answer: true },
  });
  if (!question) {
    return NextResponse.json({ error: "Question not found" }, { status: 404 });
  }

  const now = new Date();
  const timedOut = gq.timerEndsAt ? now > gq.timerEndsAt : false;
  const correct = !timedOut && isCorrectAnswer(answerText, question.answer);

  // Always alternate chooser based on who selected this question
  const chooserId = gq.selectedByPlayerId ?? game.currentPlayerId;
  const nextChooserId = nextPlayerId(game.players, chooserId);

  // Helper: award points (optional) and ALWAYS advance chooser + close question
  const closeQuestionAndAdvance = async (awardedToPlayerId: number | null) => {
    if (awardedToPlayerId !== null) {
      await prisma.gamePlayer.update({
        where: { id: awardedToPlayerId },
        data: { score: { increment: question.value } },
      });
    }

    await prisma.gameQuestion.update({
      where: { id: gq.id },
      data: {
        status: "USED",
        awardedToPlayerId: awardedToPlayerId ?? undefined,
      },
    });

    await prisma.game.update({
      where: { id: gid },
      data: {
        currentQuestionId: null,
        currentPlayerId: nextChooserId, // ✅ ALWAYS alternate after resolved question
      },
    });

    return nextChooserId;
  };

  // -----------------------
  // Phase 1: initial attempt
  // -----------------------
  if (gq.status === "REVEALED") {
    if (correct) {
      await prisma.gameQuestion.update({
        where: { id: gq.id },
        data: { firstAttemptByPlayerId: playerId },
      });

      const next = await closeQuestionAndAdvance(playerId);
      return NextResponse.json({ ok: true, nextPlayerId: next });
    }

    // Wrong (or timed out): transition to STEAL (do NOT close the question yet)
    await prisma.gameQuestion.update({
      where: { id: gq.id },
      data: {
        status: "STEAL",
        firstAttemptByPlayerId: playerId,
      },
    });

    // Chooser does NOT change yet because the question is still unresolved
    return NextResponse.json({ ok: true, phase: "STEAL", nextPlayerId: game.currentPlayerId });
  }

  // -----------------------
  // Phase 2: steal attempt
  // -----------------------
  if (gq.status === "STEAL") {
    if (correct) {
      await prisma.gameQuestion.update({
        where: { id: gq.id },
        data: { stealAttemptByPlayerId: playerId },
      });

      const next = await closeQuestionAndAdvance(playerId);
      return NextResponse.json({ ok: true, nextPlayerId: next });
    }

    // Failed steal: resolve question with no points, but STILL alternate chooser
    await prisma.gameQuestion.update({
      where: { id: gq.id },
      data: { stealAttemptByPlayerId: playerId },
    });

    const next = await closeQuestionAndAdvance(null);
    return NextResponse.json({ ok: true, nextPlayerId: next });
  }

  return NextResponse.json(
    { error: "Question not in answerable state" },
    { status: 409 }
  );
}
