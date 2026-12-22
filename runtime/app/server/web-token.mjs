import {randomBytes} from 'node:crypto'
export const internalToken=randomBytes(32).toString('hex')
