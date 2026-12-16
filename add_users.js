const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const crypto = require('crypto');
function hashPassword(pw){const salt=crypto.randomBytes(16);const h=crypto.scryptSync(pw,salt,64,{N:16384,r:8,p:1});return ['scrypt',16384,8,1,salt.toString('base64url'),h.toString('base64url')].join('$');}
function requiredEnv(name){const v=process.env[name];if(!v)throw new Error(name+' must be set');return v;}


async function main() {
  const users = [
    {
      username: 'liliya',
      password: hashPassword(requiredEnv('SEED_OWNER_PASSWORD')),
      name: 'Владелец',
      role: 'OWNER'
    },
    {
      username: 'anya',
      password: hashPassword(requiredEnv('SEED_ACCOUNTANT_PASSWORD')),
      name: 'Бухгалтер',
      role: 'ACCOUNTANT'
    }
  ];

  for (const userData of users) {
    const user = await prisma.user.upsert({
      where: { username: userData.username },
      update: { password: userData.password, name: userData.name, role: userData.role },
      create: userData
    });
    console.log(`✅ User created/updated: ${user.username} (${user.role})`);
  }

  console.log('\nAll users in database:');
  const all = await prisma.user.findMany();
  all.forEach(u => console.log(`  - ${u.username} | ${u.role} | ${u.name}`));
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
