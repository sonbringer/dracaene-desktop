import Foundation
import CryptoKit

enum PetError: LocalizedError {
    case message(String)
    var errorDescription: String? {
        switch self { case .message(let text): return text }
    }
}

// Only these two models and the six maps actually referenced by the rig can
// cross the bridge. Do not give the renderer access to the enclosing directory.
struct ModelFolder {
    static let body = "德蕾琪娜.pmx"
    static let digests = [
        body: "60055f983668d6b471c88c3ea88a0bb7046b47657c942482b5b5c08b926fc738",
        "武器.pmx": "2ee69ff127bfb3a3dd0f148a8f8d2dca82e50b0dfb8cb5f2321b061a75c73462"
    ]
    static let files = Set(Array(digests.keys) + ["颜", "体", "肌+", "发+", "体2", "武器"].map { "tex/\($0).png" })
    let root: URL

    init(_ directory: URL) throws {
        let dir = directory.standardizedFileURL.resolvingSymlinksInPath()
        let nested = dir.appendingPathComponent("德蕾琪娜", isDirectory: true)
        root = FileManager.default.fileExists(atPath: dir.appendingPathComponent(Self.body).path) ? dir :
            (FileManager.default.fileExists(atPath: nested.appendingPathComponent(Self.body).path) ? nested.resolvingSymlinksInPath() : dir)
        let missing = Self.files.sorted().filter { (try? self.file($0)) == nil }
        guard missing.isEmpty else {
            throw PetError.message("请选解压后的原版人物文件夹。缺少或无法读取\n" + missing.joined(separator: "、"))
        }
        for name in Self.digests.keys { _ = try bytes(name) }
    }

    private func file(_ name: String) throws -> URL {
        guard Self.files.contains(name) else { throw PetError.message("未登记的素材") }
        let url = root.appendingPathComponent(name).resolvingSymlinksInPath()
        let info = try url.resourceValues(forKeys: [.isRegularFileKey,.fileSizeKey,.isReadableKey])
        guard url.path.hasPrefix(root.path + "/"), info.isReadable == true, info.isRegularFile == true,
              let n = info.fileSize, n > 0, n <= 32*1024*1024 else {
            throw PetError.message("素材不可用 " + name)
        }
        return url
    }

    func bytes(_ name: String) throws -> Data {
        let data = try Data(contentsOf: file(name), options: .mappedIfSafe)
        if let expected = Self.digests[name] {
            let actual = SHA256.hash(data:data).map { String(format:"%02x",$0) }.joined()
            guard actual == expected else {
                throw PetError.message("文件与已验证的原版不一致，请选用未修改的原版目录。\n" + name)
            }
        }
        return data
    }
}

final class PetStorage {
    let home: URL
    let assets: URL
    let prefs: UserDefaults
    let test: Bool
    let fileManager = FileManager.default
    var settings: URL { home.appendingPathComponent("settings.json") }
    var backup: URL { home.appendingPathComponent("settings.last-good.json") }
    var lock: Int32 = -1
    var candidate: Data?
    init(test: Bool) throws {
        self.test = test
        assets = Bundle.main.resourceURL!
        if test {
            home = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            prefs = UserDefaults(suiteName: "test."+home.lastPathComponent)!
        } else {
            home = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                       appropriateFor: nil, create: true).appendingPathComponent("WanzhouPet")
            prefs = .standard
        }
        try fileManager.createDirectory(at: home,withIntermediateDirectories:true)
    }
    func claim() throws -> Bool {
        lock = open(home.appendingPathComponent("instance.lock").path, O_CREAT|O_RDWR|O_CLOEXEC, 0o600)
        guard lock >= 0 else { throw PetError.message("无法创建运行锁，请检查配置目录权限。") }
        return flock(lock,LOCK_EX|LOCK_NB) == 0
    }
    func prepare() throws {
        if !fileManager.fileExists(atPath:settings.path) {
            try fileManager.copyItem(at:assets.appendingPathComponent("settings.json"),to:settings)
        }
    }
    func configuration(_ file: URL) throws -> [String:Any] {
        let data = try Data(contentsOf:file)
        guard data.count <= 65536,let obj = try JSONSerialization.jsonObject(with:data) as? [String:Any]
        else {throw PetError.message("请检查 settings.json 的格式和大小。")}
        return obj
    }
    func readSettings() -> [String:Any] {
        let current = try? configuration(settings)
        candidate = current.flatMap { try? JSONSerialization.data(withJSONObject:$0,options:[.prettyPrinted,.sortedKeys]) }
        return ["current":current ?? [:],"backup":(try? configuration(backup)) ?? [:]]
    }
    func accept(_ bytes:Data?) {
        guard let bytes=bytes,(try? Data(contentsOf:backup)) != bytes else{return}
        do {try bytes.write(to:backup,options:.atomic)}
        catch {NSLog("无法备份设置 %@",error.localizedDescription)}
    }
    func cleanup() {
        if test {
            prefs.removePersistentDomain(forName:"test."+home.lastPathComponent)
            try? fileManager.removeItem(at:home)
        }
    }
}
