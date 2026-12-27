export function universalRetryDelayMs(attempt:number,baseMs=15*60*1000,maxMs=6*60*60*1000){
 const normalized=Math.max(1,Math.trunc(Number(attempt)||1));
 return Math.min(maxMs,baseMs*Math.pow(2,Math.min(5,normalized-1)));
}
