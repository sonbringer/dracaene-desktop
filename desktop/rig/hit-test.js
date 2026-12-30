// Called by the desktop host only while the pointer is over the window.
// The WebGL drawing buffer must be preserved between animation frames.
function makePetHitTest(renderer) {
  const gl=renderer.getContext()
  const radius=5 // AppKit points, independent of the display's backing scale
  const alpha=102 // ignore ground shadows and very faint edges
  let pixels=new Uint8Array(0)
  return function hit(x,y){
    if(!(x>=0&&x<1&&y>=0&&y<1) || gl.isContextLost())return false
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
    if(!w||!h||!innerWidth||!innerHeight)return false
    // AppKit gives us normalized, top-left coordinates. readPixels starts
    // at the bottom left. Read a small patch, never the whole framebuffer.
    const sx=w/innerWidth,sy=h/innerHeight,cx=x*w,cy=(1-y)*h
    const left=Math.max(0,Math.floor(cx-radius*sx)),bottom=Math.max(0,Math.floor(cy-radius*sy))
    const width=Math.min(w,Math.ceil(cx+radius*sx))-left
    const height=Math.min(h,Math.ceil(cy+radius*sy))-bottom
    if(pixels.length<4*width*height)pixels=new Uint8Array(4*width*height)
    gl.readPixels(left,bottom,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    for(let j=0;j<height;j++){
      const dy=(bottom+j+.5-cy)/sy
      for(let i=0;i<width;i++){
        if(pixels[4*(j*width+i)+3]<alpha)continue
        const dx=(left+i+.5-cx)/sx
        if(dx*dx+dy*dy<=radius*radius)return true
      }
    }
    return false
  }
}
