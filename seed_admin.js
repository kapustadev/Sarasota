const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const crypto = require('crypto');
function hashPassword(pw){const salt=crypto.randomBytes(16);const h=crypto.scryptSync(pw,salt,64,{N:16384,r:8,p:1});return ['scrypt',16384,8,1,salt.toString('base64url'),h.toString('base64url')].join('$');}
function requiredEnv(name){const v=process.env[name];if(!v)throw new Error(name+' must be set');return v;}


async function main() {
  const user = await prisma.user.create({
    data: {
      username: 'admin',
      password: hashPassword(requiredEnv('SEED_ADMIN_PASSWORD')),
      name: 'Владелец',
      role: 'OWNER'
    }
  });

  console.log('Admin user created:', user.username);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
