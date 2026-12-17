import {Agent} from 'undici'

// The connection's AbortSignal owns the deadline (up to 60 minutes). Do not let
// Undici's independent 300-second header/body default cut off a longer request.
const dispatcher=new Agent({headersTimeout:3_610_000,bodyTimeout:3_610_000})
export const fetchLocalModel:typeof fetch=(input,init)=>{
 const options={...init,dispatcher}
 return fetch(input,options)
}
