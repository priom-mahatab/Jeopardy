import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
    const categories = await prisma.category.findMany({
        orderBy: { id: "asc" },
        include: {
            questions: {
                orderBy: {value: "asc" },
                select: { id: true, value: true, prompt: true, isUsed: true },
            },
        },
    });

    return NextResponse.json({ categories });
}