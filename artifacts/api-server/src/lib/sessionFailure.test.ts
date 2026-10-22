import {describe,it,expect} from 'vitest';
import {sessionFailure} from './sessionFailure';
describe('Session errors',()=>{
 it.each(['ENOTFOUND','ECONNREFUSED','ETIMEDOUT','28P01'])('returns a safe unavailable response for %s',code=>{
  const failure=sessionFailure({message:'Failed query: select sensitive columns; params: private-user',cause:{code}});
  expect(failure.status).toBe(503);
  expect(failure.code).toBe('DATABASE_UNAVAILABLE');
  expect(JSON.stringify(failure)).not.toMatch(/select|private-user|params/);
 });
 it('does not expose SQL or unknown error messages',()=>{
  expect(sessionFailure(new Error('secret query'))).toEqual({status:500,code:'SESSION_SETUP_FAILED',error:'Your workspace session could not be loaded. Please try again.'});
 });
});
