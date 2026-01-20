const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

async function main() {
  await prisma.question.deleteMany();
  await prisma.category.deleteMany();

  const categories = [
    {
      name: "Transfers",
      questions: [
        {
          value: 200,
          prompt: "He moved from Dortmund to Barcelona in 2017.",
          answer: "Ousmane Dembele",
        },
        {
          value: 400,
          prompt: "Record signing for Liverpool in 2018 from Roma.",
          answer: "Alisson Becker",
        },
        {
          value: 600,
          prompt:
            "Portuguese midfielder who joined Wolves in 2017 and became captain",
          answer: "Ruben Neves",
        },
      ],
    },
    {
      name: "World Cup",
      questions: [
        {
          value: 200,
          prompt: "Country that won the 2014 FIFA World Cup",
          answer: "Germany",
        },
        {
          value: 400,
          prompt: "Who won the Golden Boot at the 2018 FIFA World Cup?",
          answer: "Harry Kane",
        },
        {
          value: 600,
          prompt: "First African nation to reach a World Cup semi-final (men).",
          answer: "Morocco",
        },
      ],
    },
  ];

  for (const c of categories) {
    await prisma.category.create({
      data: {
        name: c.name,
        questions: { create: c.questions },
      },
    });
  }

  console.log("Seed complete.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
