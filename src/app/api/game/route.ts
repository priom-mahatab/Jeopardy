// POST /api/game to create a new game

import { NextResponse } from "next/server";
import {prisma} from "@/lib/prisma";

export async function POST(req: Request) {
    const body = await req.json().catch(() => null);
    const player1 = (body?.player1 ?? "Player 1").toString().trim();
    const player2 = (body?.player2 ?? "Player 2").toString().trim();

    const questions = await prisma.question.findMany( {select :{id: true}});
    const game = await prisma.game.create({
        data: {
            status: "ACTIVE",
            currentPlayerId: 0,
            players: {
                create: [
                    {name: player1, turnOrder: 1},
                    {name: player2, turnOrder: 2},
                ],
            },
            gameQuestions: {
                    create: (questions).map((q) => ({
                        questionId: q.id,
                        status: "AVAILABLE"
                    })),
                },
        },
        include: {players: true},
    });

    const p1 = game.players.find((p) => p.turnOrder === 1)!;
    const updated = await prisma.game.update({
        where: {id: game.id },
        data: {currentPlayerId: p1.id },
        include: { players: true },
    });

    return NextResponse.json({ gameId: updated.id });
    
    

}
