// Makes the key pair web push needs. Prints KEY=value lines to add to the DigitalOcean secret
// (and your local .env). The private key must never be committed or pasted into chat.
import { generateKeyPairSync } from 'node:crypto'

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
const pub = publicKey.export({ format: 'jwk' })
const priv = privateKey.export({ format: 'jwk' })
const publicRaw = Buffer.concat([Buffer.from([4]), Buffer.from(pub.x, 'base64url'), Buffer.from(pub.y, 'base64url')])
console.log(`NUXT_VAPID_PUBLIC_KEY=${publicRaw.toString('base64url')}`)
console.log(`NUXT_VAPID_PRIVATE_KEY=${priv.d}`)
