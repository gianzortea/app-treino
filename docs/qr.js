import qrcode from './vendor/qrcode.js'

export function draw(canvas,text){
  const qr=qrcode(0,'M')
  qr.addData(text)
  qr.make()
  const size=qr.getModuleCount(),scale=7
  canvas.width=canvas.height=scale*(size+8)
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle='#10151c'
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    if(qr.isDark(y,x))ctx.fillRect(scale*(x+4),scale*(y+4),scale,scale)
  }
}

// Decode locally, without sending frames anywhere or creating a gallery photo.
export async function scan(video,signal,onResult){
  await import('./vendor/jsQR.js')
  if(signal.aborted)return
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  const stream=await navigator.mediaDevices.getUserMedia({
    video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960}},audio:false
  })
  const stop=()=>{
    for(const track of stream.getTracks())track.stop()
    video.srcObject=null
    canvas.width=canvas.height=0
  }
  if(signal.aborted){stop();return}
  signal.addEventListener('abort',stop,{once:true})
  try{
    video.muted=true
    video.srcObject=stream
    await video.play()
    while(!signal.aborted){
      if(!stream.active)throw Error('Câmera interrompida.')
      if(video.videoWidth&&video.readyState>=2){
        const scale=Math.min(1,1080/Math.max(video.videoHeight,video.videoWidth))
        canvas.width=Math.round(video.videoWidth*scale)
        canvas.height=Math.round(video.videoHeight*scale)
        ctx.drawImage(video,0,0,canvas.width,canvas.height)
        const frame=ctx.getImageData(0,0,canvas.width,canvas.height)
        const result=globalThis.jsQR(frame.data,frame.width,frame.height,{inversionAttempts:'dontInvert'})
        if(result){onResult(result.data);return}
      }
      await new Promise(resolve=>setTimeout(resolve,180))
    }
  }finally{
    signal.removeEventListener('abort',stop)
    stop()
  }
}
