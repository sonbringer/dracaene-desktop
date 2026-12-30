import AppKit
import WebKit

final class DragView: NSView {
    var menuForPet: NSMenu?
    private var press: (point:NSPoint, origin:NSPoint)?
    var hasPress:Bool { press != nil }
    private var moving=false
    private var area:NSTrackingArea?
    private var lastMove:TimeInterval=0
    override func updateTrackingAreas(){
        super.updateTrackingAreas()
        if let old=area {removeTrackingArea(old)}
        let next=NSTrackingArea(rect:.zero,options:[.inVisibleRect,.mouseMoved,.activeAlways],owner:self,userInfo:nil)
        area=next
        addTrackingArea(next)
    }
    override func mouseMoved(with event:NSEvent){
        guard press==nil,NSEvent.pressedMouseButtons==0,event.timestamp-lastMove>0.022 else{return}
        lastMove=event.timestamp
        let p=convert(event.locationInWindow,from:nil)
        (NSApp.delegate as? PetWindow)?.stroke(p.x/bounds.width,1-p.y/bounds.height)
    }
    override func mouseDown(with event: NSEvent){
        if event.modifierFlags.contains(.control) { rightMouseDown(with:event); return }
        guard let window=window else{return}
        moving=false
        press=(NSEvent.mouseLocation,window.frame.origin)
    }
    override func mouseDragged(with event:NSEvent){
        guard let start=press else{return}
        let m=NSEvent.mouseLocation,dx=m.x-start.point.x,dy=m.y-start.point.y
        if !moving && hypot(dx,dy)<5{return}
        moving=true
        window?.setFrameOrigin(NSPoint(x:start.origin.x+dx,y:start.origin.y+dy))
    }
    override func mouseUp(with event:NSEvent){
        guard press != nil else{return}
        press=nil
        guard !moving else{(NSApp.delegate as? PetWindow)?.savePosition();return}
        let p=convert(event.locationInWindow,from:nil)
        if bounds.contains(p){
            (NSApp.delegate as? PetWindow)?.pat(p.x/bounds.width,1-p.y/bounds.height)
        }
    }
    override func rightMouseDown(with event: NSEvent){
        (NSApp.delegate as? PetWindow)?.syncSize()
        if let menu=menuForPet { NSMenu.popUpContextMenu(menu,with:event,for:self) }
    }
    override func scrollWheel(with event: NSEvent){
        (NSApp.delegate as? PetWindow)?.resize(event.scrollingDeltaY)
    }
    override var acceptsFirstResponder: Bool { true }
    override func acceptsFirstMouse(for event:NSEvent?) -> Bool { true }
}
final class PetWindow: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler, WKScriptMessageHandlerWithReply, NSMenuDelegate {
    private var window:NSPanel!
    private var page:WKWebView!
    private var drag:DragView!
    private let store: PetStorage
    private var check:Bool {store.test}
    private var prefs:UserDefaults {store.prefs}
    private let key="position"
    private let ratio:CGFloat=1.05
    private var folder:ModelFolder?
    private var status:NSStatusItem!
    private var timeout:DispatchWorkItem?
    private var restart:DispatchWorkItem?
    private var generation=0
    private var failures=[Date]()
    private var errorText=""
    private var recoveringTest=false
    private var fallback=""
    private var hidden=false, paused=false, through=false, asleep=false
    private var selecting=false, configured=false, hasLoaded=false
    private var shouldPause:Bool {paused || hidden || asleep}
    private var pointerInterval:TimeInterval=0
    private var timer:Timer?
    private var readyHandler:(()->Void)?
    private var termination:DispatchSourceSignal?
    private let reveal = Notification.Name("local.wanzhou.pet.reveal")
    init(_ store:PetStorage){self.store=store}
    private var sampling=false
    private var lastSample: NSPoint?
    private var lastProbe: TimeInterval=0
    private weak var pitchSlider:NSSlider?
    private weak var yawSlider:NSSlider?
    private weak var sizeSlider:NSSlider?
    private weak var pitchLabel:NSTextField?
    private weak var yawLabel:NSTextField?
    private weak var sizeLabel:NSTextField?
    // A nil pitch follows the seated camera. An explicit 20° stays locked.
    private struct Appearance:Codable,Equatable {
        var pitch:Double?
        var yaw:Double=0
        var face:String="default"
    }
    private var appearance=Appearance()
    private var appearanceKey:String { key+".appearance" }
    private var yaw:Double {appearance.yaw}
    private var tilt:Double {appearance.pitch ?? 20}
    private var faceItems=[[String:String]]()
    private var hasYaw=false
    private var margins=NSEdgeInsetsZero
    private var hasControls=false
    private var mainArea:NSRect {
        (NSScreen.screens.first ?? NSScreen.main)?.visibleFrame ?? NSRect(x:0,y:0,width:1280,height:720)
    }
    // Coordinates are in AppKit points inside the primary display's work area.
    // Leave travel space beyond the right edge of the transparent panel.
    private func home(_ size:NSSize, in area:NSRect)->NSPoint {
        NSPoint(x:max(area.minX,area.maxX-size.width-72),
                y:max(area.minY,min(area.minY+100,area.maxY-size.height)))
    }
    private func initialFrame()->NSRect{
        let area=mainArea
        let h=min(area.height*0.51,410,area.width/ratio).rounded(.down)
        let size=NSSize(width:(h*ratio).rounded(),height:h)
        return NSRect(origin:home(size,in:area),size:size)
    }
    // The saved rectangle and the size controls refer to the character's
    // original viewport. Side views need extra transparent room for the prop.
    private var logicalFrame:NSRect{
        let r=window.frame,m=margins
        return NSRect(x:r.minX+m.left,y:r.minY+m.bottom,
                      width:r.width-m.left-m.right,height:r.height-m.top-m.bottom)
    }
    private func place(_ r:NSRect){
        let extended=hasYaw && (yaw != 0 || tilt != 20)
        let pad=extended ? r.height : 0
        // The shield sweeps farther across the image as the lens approaches
        // the floor. Allow space above, too, when viewing an inverted image.
        let angle=CGFloat(tilt) * .pi / 180
        let low=max(0,-sin(angle)), inverted=max(0,-cos(angle))
        let horizontal=max(0,1-3*max(0,sin(angle)))
        let side=round(pad*(0.26+0.12*horizontal+0.42*low))
        let bottom=round(pad*(0.53+0.34*low))
        let top=round(pad*(0.12+0.71*low+0.58*inverted))
        margins=NSEdgeInsets(top:top,left:side,bottom:bottom,right:side)
        let outer=NSRect(x:r.minX-side,y:r.minY-bottom,width:r.width+2*side,height:r.height+bottom+top)
        if window.frame != outer {window.setFrame(outer,display:true)}
        syncSize()
        if hasYaw {
            page.evaluateJavaScript("window.petViewport?.(\(r.height),\(bottom-top))")
        }
    }
    @objc func resetPosition(){
        let area=mainArea
        var size=logicalFrame.size
        // Only shrink a panel that no longer fits after a display change.
        let fit=min(1,area.width/size.width,area.height/size.height)
        if fit<1 {size=NSSize(width:floor(size.width*fit),height:floor(size.height*fit))}
        place(NSRect(origin:home(size,in:area),size:size))
        savePosition()
    }
    func stroke(_ x:CGFloat,_ y:CGFloat){
        if !shouldPause && hasControls {page.evaluateJavaScript("window.petStroke?.(\(x),\(y))")}
    }
    func pat(_ x:CGFloat,_ y:CGFloat){
        if shouldPause{return}
        page.evaluateJavaScript("window.petPat?.(\(x),\(y))")
    }
    @discardableResult private func add(_ menu:NSMenu,_ title:String,_ action:Selector)->NSMenuItem{
        let item=menu.addItem(withTitle:title,action:action,keyEquivalent:"")
        item.target=self
        return item
    }
    private func submenu(_ menu:NSMenu,_ title:String)->NSMenu{
        let item=menu.addItem(withTitle:title,action:nil,keyEquivalent:"")
        let child=NSMenu(title:title)
        item.submenu=child
        return child
    }
    private func sliderRow(_ menu:NSMenu,_ title:String,_ value:Double,_ action:Selector,
                           unit:String="°",range:ClosedRange<Double> = -180...180)->(NSSlider,NSTextField){
        let row=NSView(frame:NSRect(x:0,y:0,width:264,height:32))
        let label=NSTextField(labelWithString:title)
        label.frame=NSRect(x:18,y:8,width:34,height:17)
        let readout=NSTextField(labelWithString:"\(Int(value.rounded()))\(unit)")
        readout.font=NSFont.monospacedDigitSystemFont(ofSize:12,weight:.regular)
        readout.alignment = .right
        readout.frame=NSRect(x:198,y:8,width:49,height:17)
        let slider=NSSlider(value:value,minValue:range.lowerBound,maxValue:range.upperBound,target:self,action:action)
        slider.frame=NSRect(x:54,y:5,width:144,height:22)
        slider.isContinuous=true
        slider.setAccessibilityLabel(title)
        row.addSubview(label);row.addSubview(slider);row.addSubview(readout)
        let item=NSMenuItem()
        item.view=row
        menu.addItem(item)
        return (slider,readout)
    }
    private func installMenu(_ controls:[String:Any]){
        let menu=NSMenu()
        hasControls=false
        if let quick=controls["shortcut"] as? [String:String],let title=quick["title"],
           let release=quick["release"],let items=controls["items"] as? [[String:String]]{
            hasControls=true
            let shortcut=add(menu,title,#selector(performMotion(_:)))
            shortcut.representedObject=quick["id"]
            shortcut.toolTip="再次点击可"+release
            add(menu,"回到待机",#selector(performMotion(_:))).representedObject="T02"
            let list=submenu(menu,"动作")
            for item in items {
                if let title=item["title"],let id=item["id"] {
                    add(list,title,#selector(performMotion(_:))).representedObject=id
                }
            }
        }
        if !faceItems.isEmpty {
            let faces=submenu(menu,"表情")
            for entry in faceItems{
                guard let id=entry["id"],let title=entry["title"] else{continue}
                let item=add(faces,title,#selector(selectFace(_:)))
                item.representedObject=id
                item.state=id==appearance.face ? .on : .off
            }
        }
        menu.addItem(.separator())
        let camera=submenu(menu,"视角与大小")
        (pitchSlider,pitchLabel)=sliderRow(camera,"上下",tilt,#selector(setPitch(_:)))
        if hasYaw {
            (yawSlider,yawLabel)=sliderRow(camera,"左右",yaw,#selector(setYaw(_:)))
        }
        (sizeSlider,sizeLabel)=sliderRow(camera,"大小",sizePercent,#selector(setSize(_:)),unit:"%",range:sizeRange)
        camera.addItem(.separator())
        if hasYaw {
            add(camera,"面朝左（90°）",#selector(presetYaw(_:))).tag=90
            add(camera,"面朝右（−90°）",#selector(presetYaw(_:))).tag = -90
            add(camera,"恢复正面（0°）",#selector(presetYaw(_:))).tag=0
        }
        add(camera,"恢复 20° 俯角",#selector(resetPitch))
        add(camera,"恢复默认大小（100%）",#selector(resetSize))
        add(menu,"重载配置",#selector(reloadConfig)).toolTip="重新读取动作配置并恢复默认大小、视角和待机表情"
        add(menu,"回到初始位置",#selector(resetPosition))
        menu.addItem(.separator())
        add(menu,"退出小挽昼",#selector(quit))
        drag.menuForPet=menu
        configured=true
    }
    private func restoreAppearance(){
        guard let data=prefs.data(forKey:appearanceKey),
              var saved=try? JSONDecoder().decode(Appearance.self,from:data) else{return}
        if !hasYaw || !(-180...180).contains(saved.yaw) {saved.yaw=0}
        if let pitch=saved.pitch,!(-180...180).contains(pitch) {saved.pitch=nil}
        if !faceItems.contains(where:{$0["id"]==saved.face}) {saved.face="default"}
        appearance=saved
        place(logicalFrame)
        applyAppearance(save:false)
    }
    private func applyAppearance(save:Bool=true){
        guard let data=try? JSONEncoder().encode(appearance) else{return}
        if save {prefs.set(data,forKey:appearanceKey)}
        page.evaluateJavaScript("""
            (() => {
              const view=\(String(decoding:data,as:UTF8.self))
              window.petYaw?.(view.yaw)
              if (view.pitch==null && window.petResetPitch) window.petResetPitch()
              else window.petPitch?.(view.pitch ?? 20)
              window.petExpression?.(view.face)
            })()
            """)
    }
    @objc private func resetAppearance(){
        appearance=Appearance()
        resetSize()
        applyAppearance()
    }
    private func configError(_ text:String){
        if check {print("配置错误",text);return}
        let alert=NSAlert()
        alert.messageText="未能重载配置，已保留原设置"
        alert.informativeText=text
        alert.runModal()
    }
    @objc func reloadConfig(){
        do {
            let settings=try store.configuration(store.settings)
            let json=try JSONSerialization.data(withJSONObject:settings)
            let arg=String(decoding:json,as:UTF8.self)
            page.evaluateJavaScript("window.petConfigure(JSON.parse(\(String(decoding:try JSONEncoder().encode(arg),as:UTF8.self))))"){ [weak self] result,err in
                guard let self=self else{return}
                if let controls=result as? [String:Any] {
                    self.resetAppearance()
                    self.installMenu(controls)
                    self.store.accept(json)
                    self.fallback=""
                    self.indicate()
                }
                else {self.configError(err?.localizedDescription ?? "请检查 settings.json 中的动作编号和时间间隔。")}
            }
        }catch {configError(error.localizedDescription)}
    }
    @objc func performMotion(_ sender:NSMenuItem){
        if paused {togglePause()}
        guard let id=sender.representedObject as? String,let data=try? JSONEncoder().encode(id) else{return}
        let value=String(decoding:data,as:UTF8.self)
        page.evaluateJavaScript("window.petAction?.(\(value))")
    }
    @objc func selectFace(_ sender:NSMenuItem){
        guard let id=sender.representedObject as? String else{return}
        appearance.face=id
        for item in sender.menu?.items ?? [] {item.state=item===sender ? .on : .off}
        applyAppearance()
    }
    private func changeYaw(_ angle:Double){
        appearance.yaw=angle.rounded()
        yawSlider?.doubleValue=yaw
        yawLabel?.stringValue="\(Int(yaw))°"
        place(logicalFrame)
        applyAppearance()
    }
    @objc func presetYaw(_ sender:NSMenuItem){changeYaw(Double(sender.tag))}
    @objc func setYaw(_ sender:NSSlider){changeYaw(sender.doubleValue)}
    @objc func resetPitch() {
        appearance.pitch=nil
        pitchSlider?.doubleValue=20
        pitchLabel?.stringValue="20°"
        place(logicalFrame)
        applyAppearance()
    }
    @objc func setPitch(_ sender:NSSlider) {
        appearance.pitch=sender.doubleValue.rounded()
        pitchLabel?.stringValue="\(Int(tilt))°"
        place(logicalFrame)
        applyAppearance()
    }
    private func passThrough(_ value:Bool){
        if window.ignoresMouseEvents != value {window.ignoresMouseEvents=value}
    }
    private func updatePointer(){
        // A press belongs to the window that received it until button-up.
        // Never steal a drag started in another app, or drop our own drag.
        guard !hidden && !through && !asleep && configured else{passThrough(true);return}
        if drag.hasPress {passThrough(false);return}
        if NSEvent.pressedMouseButtons != 0 {return}
        let frame=window.frame,mouse=NSEvent.mouseLocation
        let close=frame.insetBy(dx:-90,dy:-90).contains(mouse)
        setPolling(close ? 1/60 : 1/15)
        guard hasLoaded && configured && frame.contains(mouse) && window.occlusionState.contains(.visible) else {
            lastSample=nil
            passThrough(true)
            return
        }
        let now=ProcessInfo.processInfo.systemUptime
        // Also retest stationary pointers as the character moves under them.
        if sampling || (mouse==lastSample && now-lastProbe<1.0/30) {return}
        lastSample=mouse;lastProbe=now;sampling=true
        let x=(mouse.x-frame.minX)/frame.width,y=(frame.maxY-mouse.y)/frame.height
        page.evaluateJavaScript("window.petHitTest?.(\(x),\(y))"){[weak self] result,err in
            guard let self=self else{return}
            self.sampling=false
            guard self.configured && !self.through && !self.hidden && !self.asleep else {self.passThrough(true);return}
            guard !self.drag.hasPress && NSEvent.pressedMouseButtons==0 else{return}
            let current=NSEvent.mouseLocation
            guard self.window.frame==frame && frame.contains(current) else {
                self.passThrough(true)
                self.lastSample=nil
                return
            }
            if hypot(current.x-mouse.x,current.y-mouse.y)>5 {
                self.passThrough(true)
                return
            }
            self.passThrough(err != nil || result as? Bool != true)
        }
    }
    // Derive the percentage from the saved character viewport, excluding
    // transparent camera margins. Dragging to another screen changes the limit.
    private var sizeArea:NSRect{
        let r=logicalFrame,center=NSPoint(x:r.midX,y:r.midY)
        return NSScreen.screens.first(where:{$0.frame.contains(center)})?.visibleFrame
            ?? window.screen?.visibleFrame ?? mainArea
    }
    private func heightLimits(in area:NSRect)->ClosedRange<CGFloat>{
        let maximum=floor(min(area.height*0.94,area.width/ratio))
        return min(190,maximum)...maximum
    }
    private func percent(_ height:CGFloat)->Double{
        Double((100*height/initialFrame().height).rounded())
    }
    private var sizePercent:Double {percent(logicalFrame.height)}
    private var sizeRange:ClosedRange<Double>{
        let limits=heightLimits(in:sizeArea)
        return percent(limits.lowerBound)...percent(limits.upperBound)
    }
    func syncSize(){
        guard let slider=sizeSlider else{return}
        let range=sizeRange,value=sizePercent
        slider.minValue=range.lowerBound
        slider.maxValue=range.upperBound
        slider.doubleValue=value
        sizeLabel?.stringValue="\(Int(value))%"
    }
    func resize(_ step:CGFloat){resize(toHeight:logicalFrame.height+step)}
    private func resize(toHeight height:CGFloat){
        let old=logicalFrame,area=sizeArea,limits=heightLimits(in:area)
        let h=min(limits.upperBound,max(limits.lowerBound,height.rounded()))
        let w=(h*ratio).rounded()
        let x=min(area.maxX-w,max(area.minX,old.midX-w/2))
        let y=min(area.maxY-h,max(area.minY,old.minY))
        place(NSRect(x:x,y:y,width:w,height:h))
        savePosition()
    }
    @objc func setSize(_ sender:NSSlider){
        let value=sender.doubleValue.rounded()
        let limits=heightLimits(in:sizeArea)
        if value<=sender.minValue {resize(toHeight:limits.lowerBound)}
        else if value>=sender.maxValue {resize(toHeight:limits.upperBound)}
        else {resize(toHeight:initialFrame().height*CGFloat(value)/100)}
    }
    @objc func resetSize(){resize(toHeight:initialFrame().height)}
    func savePosition(){
        if !check,window != nil {prefs.set(NSStringFromRect(logicalFrame),forKey:key)}
    }
    private func setPolling(_ interval:TimeInterval){
        guard pointerInterval != interval else{return}
        pointerInterval=interval
        timer?.invalidate()
        timer=nil
        if interval>0 {
            timer=Timer.scheduledTimer(withTimeInterval:interval,repeats:true){[weak self] _ in self?.updatePointer()}
        }
    }
    private func syncActivity(){
        guard configured else{return}
        page.evaluateJavaScript("window.petPause(\(shouldPause))")
        if hidden || asleep {window.orderOut(nil)}
        else {window.orderFrontRegardless()}
        if hidden || through || asleep {
            setPolling(0)
            passThrough(true)
        }else{
            setPolling(1/60)
            updatePointer()
        }
    }
    @objc func toggleVisible(){hidden.toggle();syncActivity()}
    @objc func togglePause(){paused.toggle();syncActivity()}
    @objc func toggleThrough(){through.toggle();syncActivity()}
    @objc func findPet(){
        hidden=false;through=false
        resetPosition()
        syncActivity()
    }
    @objc func revealPet(){
        if configured {hidden=false;through=false;checkScreen();syncActivity()}
        else if !selecting && timeout==nil {chooseModel()}
    }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool{
        revealPet()
        return true
    }
    @objc func checkScreen(){
        guard window != nil else{return}
        let r=logicalFrame
        let fits=NSScreen.screens.contains {screen in
            let area=screen.visibleFrame
            return area.contains(NSPoint(x:r.midX,y:r.midY)) && r.width<=area.width && r.height<=area.height
        }
        if !fits {resetPosition()} else {place(r)}
    }
    @objc func sleepScreen(){asleep=true;syncActivity()}
    @objc func wakeScreen(){
        asleep=false
        checkScreen()
        syncActivity()
    }
    @objc func openSettings(){NSWorkspace.shared.open(store.home)}
    @objc func about(){
        let alert=NSAlert()
        let version=Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
        alert.messageText="小挽昼  "+version
        alert.informativeText="独立 3D 桌宠 · 非官方学习项目\n角色与模型归原权利人所有，素材仅从本机加载。\n\n当前目录\n"+(folder?.root.path ?? "尚未选择")
        alert.addButton(withTitle:"好")
        alert.addButton(withTitle:"第三方许可")
        if alert.runModal() == .alertSecondButtonReturn {
            NSWorkspace.shared.open(store.assets.appendingPathComponent("ThirdParty.txt"))
        }
    }
    func menuNeedsUpdate(_ menu:NSMenu){
        menu.removeAllItems()
        if configured {
            add(menu,hidden ? "显示小挽昼":"隐藏小挽昼",#selector(toggleVisible))
            add(menu,paused ? "继续动画":"暂停动画",#selector(togglePause))
            add(menu,"完全鼠标穿透",#selector(toggleThrough)).state=through ? .on : .off
            add(menu,"找回小挽昼",#selector(findPet)).toolTip="显示角色，取消穿透并回到初始位置"
            menu.addItem(.separator())
            if !fallback.isEmpty {
                let note=menu.addItem(withTitle:"配置有误，已使用备用设置",action:nil,keyEquivalent:"")
                note.toolTip=fallback
            }
            add(menu,"重载配置",#selector(reloadConfig))
        }else if !errorText.isEmpty {
            menu.addItem(withTitle:"载入失败",action:nil,keyEquivalent:"").toolTip=errorText
            add(menu,"重试",#selector(retry))
        }
        add(menu,"选择模型文件夹…",#selector(chooseModel))
        add(menu,"打开配置目录",#selector(openSettings))
        menu.addItem(.separator())
        add(menu,"关于小挽昼",#selector(about))
        add(menu,"退出小挽昼",#selector(quit))
    }
    private func installTray(){
        status=NSStatusBar.system.statusItem(withLength:NSStatusItem.squareLength)
        status.button?.image=PetIcon.tray
        status.button?.toolTip="小挽昼"
        let menu=NSMenu()
        menu.delegate=self
        status.menu=menu
    }
    private func indicate(_ text:String=""){
        status?.button?.toolTip=text.isEmpty ? "小挽昼" : text
        status?.button?.image=text.isEmpty ? PetIcon.tray :
            NSImage(systemSymbolName:"exclamationmark.triangle",accessibilityDescription:"小挽昼需要处理")
    }
    @objc func chooseModel(){
        guard !selecting else{return}
        selecting=true
        defer{selecting=false}
        NSApp.activate(ignoringOtherApps:true)
        let panel=NSOpenPanel()
        panel.canChooseFiles=false
        panel.canChooseDirectories=true
        panel.allowsMultipleSelection=false
        panel.prompt="载入小挽昼"
        panel.message="选择自备的原版「德蕾琪娜」文件夹，内含德蕾琪娜.pmx、武器.pmx 与 tex。文件只在本机读取。"
        while panel.runModal() == .OK, let url=panel.url {
            do {
                let choice=try ModelFolder(url)
                hidden=false;through=false;paused=false
                failures.removeAll()
                load(choice)
                return
            }catch{
                let alert=NSAlert()
                alert.messageText="无法使用这个文件夹"
                alert.informativeText=error.localizedDescription
                alert.addButton(withTitle:"重新选择")
                alert.addButton(withTitle:"取消")
                if alert.runModal() != .alertFirstButtonReturn {return}
            }
        }
    }
    @objc func retry(){
        failures.removeAll()
        if let root=folder?.root,let model=try? ModelFolder(root){load(model)}
        else {chooseModel()}
    }
    private func load(_ model:ModelFolder){
        generation+=1
        let token=generation
        timeout?.cancel()
        restart?.cancel()
        setPolling(0)
        configured=false;hasLoaded=false;sampling=false
        errorText=""
        folder=model
        window.ignoresMouseEvents=true
        page?.stopLoading()
        page?.configuration.userContentController.removeAllScriptMessageHandlers()
        let cfg=WKWebViewConfiguration()
        cfg.websiteDataStore = .nonPersistent()
        cfg.userContentController.add(self,name:"pet")
        cfg.userContentController.addScriptMessageHandler(self,contentWorld:.page,name:"files")
        let box=NSView(frame:NSRect(origin:.zero,size:window.frame.size))
        page=WKWebView(frame:box.bounds,configuration:cfg)
        page.autoresizingMask=[.width,.height]
        page.navigationDelegate=self
        page.setValue(false,forKey:"drawsBackground")
        box.addSubview(page)
        drag=DragView(frame:box.bounds)
        drag.autoresizingMask=[.width,.height]
        box.addSubview(drag)
        window.contentView=box
        window.orderFrontRegardless()
        let file=store.assets.appendingPathComponent("stage.html")
        let watchdog=DispatchWorkItem{[weak self] in
            guard let self=self,self.generation==token,!self.configured else{return}
            self.failed("启动超时，请检查素材与图形环境。")
        }
        timeout=watchdog
        DispatchQueue.main.asyncAfter(deadline:.now()+25,execute:watchdog)
        page.loadFileURL(file,allowingReadAccessTo:file)
    }
    func userContentController(_ c:WKUserContentController,didReceive msg:WKScriptMessage,replyHandler:@escaping (Any?,String?)->Void){
        guard msg.webView===page,msg.frameInfo.isMainFrame,let name=msg.body as? String,let folder=folder else{
            replyHandler(nil,"读取请求无效");return
        }
        if name=="settings" {replyHandler(store.readSettings(),nil);return}
        do {replyHandler(try folder.bytes(name).base64EncodedString(),nil)}
        catch {replyHandler(nil,error.localizedDescription)}
    }
    func userContentController(_ c:WKUserContentController,didReceive msg:WKScriptMessage){
        guard msg.webView===page,msg.frameInfo.isMainFrame,let data=msg.body as? [String:Any] else{return}
        if let error=data["error"] as? String {failed(error);return}
        guard errorText.isEmpty else{return}
        guard let controls=data["controls"] as? [String:Any],let items=data["faces"] as? [[String:String]],
              data["ready"] as? Bool == true else{return}
        timeout?.cancel();timeout=nil
        errorText=""
        hasLoaded=true
        faceItems=items
        hasYaw=true
        fallback=data["fallback"] as? String ?? ""
        if fallback.isEmpty {store.accept(store.candidate)}
        indicate(fallback.isEmpty ? "" : "配置有误，已使用备用设置")
        restoreAppearance()
        installMenu(controls)
        prefs.set(folder?.root.path,forKey:"modelDirectory")
        syncActivity()
        let handler=readyHandler
        readyHandler=nil
        handler?()
    }
    private func failed(_ message:String){
        guard errorText.isEmpty else{return}
        errorText=message
        timeout?.cancel();timeout=nil
        configured=false;hasLoaded=false
        setPolling(0)
        window.orderOut(nil)
        indicate(message)
        if check && !recoveringTest {finish(false,message);return}
        failures=failures.filter{Date().timeIntervalSince($0)<60}
        if failures.count<2,let source=folder {
            failures.append(Date())
            let token=generation
            let job=DispatchWorkItem{[weak self] in
                guard let self=self,self.generation==token,!self.configured else{return}
                self.load(source)
            }
            restart=job
            DispatchQueue.main.asyncAfter(deadline:.now()+Double(failures.count),execute:job)
        }else{
            let alert=NSAlert()
            alert.messageText="小挽昼暂时无法显示"
            alert.informativeText=message+"\n可从菜单栏重试，或重新选择模型文件夹。"
            alert.runModal()
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView){
        if webView===page {failed("显示进程意外退出")}
    }
    func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){
        if webView===page {failed(error.localizedDescription)}
    }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void){
        let stage=store.assets.appendingPathComponent("stage.html").standardizedFileURL
        decisionHandler(action.request.url?.standardizedFileURL==stage ? .allow:.cancel)
    }
    func applicationDidFinishLaunching(_ notification:Notification){
        var rect=initialFrame()
        if !check,prefs.object(forKey:key)==nil,
           let old=prefs.persistentDomain(forName:"MotionPet"){
            prefs.set(old["local.pet.review.position"],forKey:key)
            prefs.set(old["local.pet.review.position.appearance"],forKey:appearanceKey)
        }
        if !check,let saved=prefs.string(forKey:key) {
            let r=NSRectFromString(saved)
            if r.minX.isFinite && r.minY.isFinite && r.height>=100 && r.height<=10000 &&
                abs(r.width-ratio*r.height)<=2 {rect=r}
        }
        window=NSPanel(contentRect:rect,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
        window.title="小挽昼"
        window.isOpaque=false
        window.backgroundColor = .clear
        window.hasShadow=false
        window.level = .floating
        window.hidesOnDeactivate=false
        window.isReleasedWhenClosed=false
        window.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.stationary,.ignoresCycle]
        window.acceptsMouseMovedEvents=true
        window.ignoresMouseEvents=true
        if check {window.alphaValue=0.016}
        else {
            installTray()
            checkScreen()
            NotificationCenter.default.addObserver(self,selector:#selector(checkScreen),name:NSApplication.didChangeScreenParametersNotification,object:nil)
            let nc=NSWorkspace.shared.notificationCenter
            for n in [NSWorkspace.willSleepNotification,NSWorkspace.screensDidSleepNotification,NSWorkspace.sessionDidResignActiveNotification]{
                nc.addObserver(self,selector:#selector(sleepScreen),name:n,object:nil)
            }
            for n in [NSWorkspace.didWakeNotification,NSWorkspace.screensDidWakeNotification,NSWorkspace.sessionDidBecomeActiveNotification]{
                nc.addObserver(self,selector:#selector(wakeScreen),name:n,object:nil)
            }
            DistributedNotificationCenter.default().addObserver(self,selector:#selector(revealPet),name:reveal,object:nil)
            signal(SIGTERM,SIG_IGN)
            termination=DispatchSource.makeSignalSource(signal:SIGTERM,queue:.main)
            termination?.setEventHandler{[weak self] in self?.quit()}
            termination?.resume()
        }
        do{
            try store.prepare()
            if check {try selfTest();return}
            let path=argument("--model") ?? prefs.string(forKey:"modelDirectory")
            if let path=path {load(try ModelFolder(URL(fileURLWithPath:path)))}
            else {chooseModel()}
        }catch{
            if check {finish(false,error.localizedDescription);return}
            indicate(error.localizedDescription)
            let alert=NSAlert()
            alert.messageText="请重新选择模型文件夹"
            alert.informativeText=error.localizedDescription
            alert.runModal()
            chooseModel()
        }
    }
    @objc func quit(){savePosition();NSApp.terminate(nil)}
    func applicationWillTerminate(_ notification:Notification){
        savePosition()
        timer?.invalidate()
        if let item=status {NSStatusBar.system.removeStatusItem(item)}
        store.cleanup()
    }
    private func finish(_ ok:Bool,_ text:String){
        print(ok ? "PASS":"FAIL",text)
        fflush(stdout)
        store.cleanup()
        exit(ok ? 0:1)
    }
    private func selfTest() throws {
        guard let path=argument("--model") else {finish(false,"请指定 --model 目录");return}
        let model=try ModelFolder(URL(fileURLWithPath:path))
        guard (try? ModelFolder(store.home))==nil,(try? model.bytes("../RM.txt"))==nil else{finish(false,"素材范围");return}
        readyHandler={ [weak self] in self?.verify() }
        load(model)
    }
    private func verify(){
        DispatchQueue.main.asyncAfter(deadline:.now()+0.55){
            let menu=NSMenu()
            self.menuNeedsUpdate(menu)
            guard menu.item(withTitle:"找回小挽昼") != nil, self.drag.menuForPet?.item(withTitle:"坐盾") != nil,
                  self.faceItems.count==10 else{self.finish(false,"菜单");return}
            self.toggleThrough()
            guard self.window.ignoresMouseEvents,self.timer==nil else{self.finish(false,"穿透");return}
            self.findPet()
            self.togglePause()
            self.toggleVisible()
            guard !self.window.isVisible,self.timer==nil else{self.finish(false,"隐藏");return}
            self.toggleVisible()
            self.togglePause()
            self.page.evaluateJavaScript("""
                (()=>{const h=petHead()
                return petStatus().frames>3 && !petStatus().paused && petHitTest(h.x,h.y)
                 && !petHitTest(.03,.4) && petPat(h.x,h.y) && petStatus().id==='D01b'})()
            """){result,error in
                guard result as? Bool==true else{self.finish(false,error?.localizedDescription ?? "渲染或摸头");return}
                print("PASS 离线导入、原生菜单、穿透、找回、暂停、隐藏、绘制、命中测试、摸头")
                self.verifyRecovery()
            }
        }
    }
    // All verification uses disposable defaults and files, never the live profile.
    private func verifyRecovery(){
        changeYaw(90)
        appearance.face="smile"
        applyAppearance()
        place(NSRect(x:90000,y:90000,width:396,height:377))
        sleepScreen()
        wakeScreen()
        guard mainArea.contains(NSPoint(x:logicalFrame.midX,y:logicalFrame.midY)) else{
            finish(false,"屏幕找回");return
        }
        let damaged=Data("{bad".utf8)
        do{try damaged.write(to:store.settings,options:.atomic)}
        catch{finish(false,error.localizedDescription);return}
        recoveringTest=true
        readyHandler={ [weak self] in
            guard let self=self else{return}
            self.recoveringTest=false
            guard self.generation==2, !self.fallback.isEmpty, self.appearance.yaw==90,
                  self.appearance.face=="smile", (try? Data(contentsOf:self.store.settings))==damaged else{
                self.finish(false,"配置恢复");return
            }
            self.page.evaluateJavaScript("petStatus()"){value,_ in
                guard let state=value as? [String:Any],state["id"] as? String=="T02",
                      state["expression"] as? String=="smile",state["yaw"] as? Int==90 else{
                    self.finish(false,"外观恢复");return
                }
                self.finish(true,"屏幕找回、模拟睡眠唤醒、图形上下文丢失重试、损坏配置回退、视角及表情恢复")
            }
        }
        page.evaluateJavaScript("""
           document.querySelector('canvas').dispatchEvent(new Event('webglcontextlost',{cancelable:true}))
        """)
        DispatchQueue.main.asyncAfter(deadline:.now()+12){self.finish(false,"恢复超时")}
    }

}

func argument(_ key:String)->String?{
    let args=CommandLine.arguments
    guard let i=args.firstIndex(of:key),i+1<args.count else{return nil}
    return args[i+1]
}

let app=NSApplication.shared
app.setActivationPolicy(.accessory)
do {
    let store=try PetStorage(test:CommandLine.arguments.contains("--check"))
    if !store.test, try !store.claim() {
        DistributedNotificationCenter.default().postNotificationName(Notification.Name("local.wanzhou.pet.reveal"),object:nil,userInfo:nil,deliverImmediately:true)
        exit(0)
    }
    let pet=PetWindow(store)
    app.delegate=pet
    withExtendedLifetime(pet){app.run()}
}catch{
    fputs(error.localizedDescription+"\n",stderr)
    exit(1)
}
