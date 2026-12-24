import Capacitor
import Photos
import UIKit
import UniformTypeIdentifiers

/// The phone's side of src/platform/index.ts: a light tick under the finger, finished files on their way to Photos, to Files or to another app, and files
/// that another app hands over.
///
/// A file arrives in pieces (begin, append, append, …) and is put together in the app's cache. Only files that begin itself has made are ever
/// written, saved, shared or deleted. Every other path is turned down, whatever the page asks for.
@objc(KathrikaPlugin)
public class KathrikaPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "KathrikaPlugin"
    public let jsName = "Kathrika"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "tick", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "begin", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "append", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "forget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveToGallery", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "awake", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "room", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reserve", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "condition", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "given", returnType: CAPPluginReturnPromise)
    ]

    private struct Problem: Error {
        let code: String
        let message: String
    }

    /// Files are handled one after the other, away from the page and the screen. `made`, `leftover`, `handed` and `lent` are only touched there, `finger` and `inFilesDialog` only on the main queue.
    private let files = DispatchQueue(label: "app.kathrika.files", qos: .userInitiated, autoreleaseFrequency: .workItem)
    private let folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("Kathrika", isDirectory: true)
    private var made: [String: URL] = [:] // the files that the page is still filling
    private var leftover: Set<String> = [] // what lay in the Inbox at the start and has not been handed over since
    private var handed: [URL] = [] // what another app has handed over and the page has not asked for yet
    private var lent: [URL] = [] // what the page is reading of it
    private var pageLoads: NSKeyValueObservation?
    private var finger: UIImpactFeedbackGenerator?
    private var inFilesDialog: (call: CAPPluginCall, file: URL)?

    @objc override public func load() {
        files.async {
            try? FileManager.default.removeItem(at: self.folder) // from the last time, when the app was stopped halfway
            self.leftover = Set((try? FileManager.default.contentsOfDirectory(atPath: Self.inbox.path)) ?? [])
        }
        NotificationCenter.default.addObserver(self, selector: #selector(opened(_:)), name: .capacitorOpenURL, object: nil)
        files.asyncAfter(deadline: .now() + 60) { [weak self] in
            self?.tidyInbox()
        }
        // iOS stops a page that needs too much memory, and Capacitor loads it again. Nobody will finish the old page's files then.
        pageLoads = webView?.observe(\.isLoading, options: [.new]) { [weak self] _, change in
            guard let self = self, change.newValue == true else { return }
            DispatchQueue.main.async { UIApplication.shared.isIdleTimerDisabled = false } // nor will anybody let the screen sleep again, if the old page kept it on
            self.files.async {
                for file in self.made.values { self.drop(file) }
            }
        }
    }

    /// "Copy to Kathrika" in the share sheet of Photos or another app. iOS has put a copy into this app's folder Documents/Inbox by now.
    @objc private func opened(_ note: Notification) {
        guard let file = (note.object as? [String: Any])?["url"] as? URL, file.isFileURL else { return }
        files.async {
            self.leftover.remove(file.lastPathComponent)
            self.handed.append(file)
            DispatchQueue.main.async {
                self.notifyListeners("given", data: [:])
            }
        }
    }

    /// The addresses of those files. Each is given out once. When the page asks again it has read them, and the copies can go.
    @objc func given(_ call: CAPPluginCall) {
        work(call) {
            for file in self.lent where Self.inInbox(file) {
                try? FileManager.default.removeItem(at: file)
            }
            self.lent = self.handed
            self.handed = []
            let list: [[String: String]] = self.lent.map { (file: URL) -> [String: String] in
                let type = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType
                return ["url": file.absoluteString, "name": file.lastPathComponent, "type": type ?? ""]
            }
            call.resolve(["files": list])
        }
    }

    private static func inInbox(_ file: URL) -> Bool {
        file.deletingLastPathComponent().lastPathComponent == "Inbox"
    }

    private static let inbox = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("Inbox", isDirectory: true)

    /// Copies from another time, when the app was stopped before the page had read them. What came after the start stays: when iOS wakes the app to hand
    /// a file over, a minute may just be up, and the file lies in the Inbox before anybody here has heard of it.
    private func tidyInbox() {
        for name in leftover {
            try? FileManager.default.removeItem(at: Self.inbox.appendingPathComponent(name))
        }
        leftover = []
    }

    @objc func tick(_ call: CAPPluginCall) {
        let strength = min(1, 0.3 + (call.getDouble("ms") ?? 10) / 30)
        DispatchQueue.main.async {
            let finger = self.finger ?? UIImpactFeedbackGenerator(style: .light)
            self.finger = finger
            finger.impactOccurred(intensity: CGFloat(strength))
            finger.prepare() // the next one often follows soon
        }
        call.resolve()
    }

    @objc func begin(_ call: CAPPluginCall) {
        work(call) {
            let dir = self.folder.appendingPathComponent(UUID().uuidString, isDirectory: true)
            let file = dir.appendingPathComponent(Self.safe(call.getString("name") ?? ""), isDirectory: false)
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            guard FileManager.default.createFile(atPath: file.path, contents: nil) else {
                throw Problem(code: "FAILED", message: "No file could be made in the app's cache")
            }
            self.made[file.path] = file
            call.resolve(["path": file.path])
        }
    }

    @objc func append(_ call: CAPPluginCall) {
        work(call) {
            let file = try self.own(call)
            do {
                guard let piece = Data(base64Encoded: call.getString("data") ?? "") else {
                    throw Problem(code: "FAILED", message: "A piece of the file arrived damaged")
                }
                let out = try FileHandle(forWritingTo: file)
                defer { try? out.close() }
                _ = try out.seekToEnd()
                try out.write(contentsOf: piece)
            } catch {
                self.drop(file) // a file with a hole in it is of no use, and its space may be needed
                throw error
            }
            call.resolve()
        }
    }

    /// The page has given up on a file.
    @objc func forget(_ call: CAPPluginCall) {
        work(call) {
            self.drop(try self.own(call))
            call.resolve()
        }
    }

    @objc func saveToGallery(_ call: CAPPluginCall) {
        let type = (call.getString("mime") ?? "").lowercased()
        // Photos takes these. Everything else (WebM, sound, captions, projects, fonts) goes where the user says, in the Files app.
        if type.hasPrefix("image/") {
            saveToPhotos(call, as: .photo)
        } else if type.hasPrefix("video/mp4") || type.hasPrefix("video/quicktime") {
            saveToPhotos(call, as: .video)
        } else {
            saveToFiles(call)
        }
    }

    /// The app may only add to the photo library, not look into it. The phone asks the user the first time.
    private func saveToPhotos(_ call: CAPPluginCall, as kind: PHAssetResourceType) {
        work(call) {
            let file = try self.take(call)
            PHPhotoLibrary.requestAuthorization(for: .addOnly) { answer in
                guard answer == .authorized || answer == .limited else {
                    self.finish(call, file, Problem(code: "DENIED", message: "Kathrika was not allowed to add to Photos. That can be changed in the phone's settings."))
                    return
                }
                let options = PHAssetResourceCreationOptions()
                options.shouldMoveFile = true // so that a long video is not on the phone twice
                PHPhotoLibrary.shared().performChanges({
                    PHAssetCreationRequest.forAsset().addResource(with: kind, fileURL: file, options: options)
                }, completionHandler: { saved, error in
                    let problem: Error? = saved ? nil : (error ?? Problem(code: "FAILED", message: "Photos did not take the file"))
                    self.finish(call, file, problem)
                })
            }
        }
    }

    private func saveToFiles(_ call: CAPPluginCall) {
        work(call) {
            let file = try self.take(call)
            DispatchQueue.main.async {
                self.filesDialogClosed(Problem(code: "CANCELLED", message: "The file was not saved")) // an earlier one that never gave an answer
                let dialog = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
                dialog.delegate = self
                if self.show(dialog, call, file) { self.inFilesDialog = (call: call, file: file) }
            }
        }
    }

    @objc func share(_ call: CAPPluginCall) {
        work(call) {
            let file = try self.take(call)
            DispatchQueue.main.async {
                let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
                sheet.completionWithItemsHandler = { app, done, _, _ in
                    // Backing out of one app leads back to the sheet, which still needs the file.
                    guard done || app == nil else { return }
                    // Some apps read the file only after the sheet has closed.
                    self.files.asyncAfter(deadline: .now() + 600) { self.drop(file) }
                }
                if self.show(sheet, call, file) { call.resolve() } // the sheet is open; the rest is between the user and the other app
            }
        }
    }

    /// Keeps the screen on while a long video is made.
    @objc func awake(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = on
        }
        call.resolve()
    }

    /// How much of the phone is free, and how often a film is on it while it is being saved. Why the app asks for this stands in PrivacyInfo.xcprivacy.
    @objc func room(_ call: CAPPluginCall) {
        let (free, all) = Self.freeAndAll()
        guard all > 0 else {
            call.reject("The phone does not say how much room it has", "FAILED")
            return
        }
        call.resolve(["free": free, "all": all, "copies": 2])
    }

    /// How the phone feels, for "Test this phone": what it says about its warmth (0 is fine, from 2 on it slows down), how full the battery is, and the memory.
    @objc func condition(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let phone = UIDevice.current
            phone.isBatteryMonitoringEnabled = true
            var says: [String: Any] = [
                "heat": ProcessInfo.processInfo.thermalState.rawValue,
                "memory": Double(ProcessInfo.processInfo.physicalMemory),
                "plugged": phone.batteryState == .charging || phone.batteryState == .full
            ]
            if phone.batteryLevel >= 0 { says["level"] = Int((phone.batteryLevel * 100).rounded()) }
            call.resolve(says)
        }
    }

    /// Puts some room aside while the phone has plenty. With `use` it goes, so that the last changes still fit on a phone that is full.
    @objc func reserve(_ call: CAPPluginCall) {
        work(call) {
            let use = call.getBool("use") ?? false
            let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            var file = dir.appendingPathComponent("reserve", isDirectory: false)
            let size = (try? file.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0
            var freed = false
            if use {
                freed = size > 0 && (try? FileManager.default.removeItem(at: file)) != nil
            } else if size < Self.aside, Self.freeAndAll().free > Self.plenty {
                var some = Data(count: Self.aside)
                some.withUnsafeMutableBytes { (bytes: UnsafeMutableRawBufferPointer) -> Void in // nothing that takes less room than it is long
                    if let start = bytes.baseAddress { arc4random_buf(start, bytes.count) }
                }
                try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
                try some.write(to: file)
                var facts = URLResourceValues()
                facts.isExcludedFromBackup = true
                try file.setResourceValues(facts)
            }
            call.resolve(["freed": freed])
        }
    }

    private static let aside = 16 << 20
    private static let plenty = 1_000_000_000.0

    /// The phone makes room by itself for what somebody wants to keep, by clearing what apps can fetch again. That counts as free, too.
    private static func freeAndAll() -> (free: Double, all: Double) {
        let here = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0] // a new address each time: one that has been asked before remembers the answer
        guard let facts = try? here.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey, .volumeAvailableCapacityKey, .volumeTotalCapacityKey]) else { return (0, 0) }
        let now = Double(facts.volumeAvailableCapacity ?? 0), cleared = Double(facts.volumeAvailableCapacityForImportantUsage ?? 0)
        return (max(now, cleared), Double(facts.volumeTotalCapacity ?? 0))
    }

    private func work(_ call: CAPPluginCall, _ job: @escaping () throws -> Void) {
        files.async {
            do {
                try job()
            } catch let problem as Problem {
                call.reject(problem.message, problem.code)
            } catch {
                let e = error as NSError
                let full = (e.domain == NSCocoaErrorDomain && e.code == NSFileWriteOutOfSpaceError)
                    || (e.domain == NSPOSIXErrorDomain && e.code == Int(ENOSPC))
                    || (e.domain == "PHPhotosErrorDomain" && e.code == 3305)
                if full {
                    call.reject("There is not enough free space on this phone", "NO_SPACE", error)
                } else {
                    call.reject("The file could not be handled: " + error.localizedDescription, "FAILED", error)
                }
            }
        }
    }

    /// The last step with a file: it goes, and the page hears how it went.
    private func finish(_ call: CAPPluginCall, _ file: URL, _ problem: Error?) {
        work(call) {
            self.drop(file)
            if let problem = problem { throw problem }
            call.resolve()
        }
    }

    private func show(_ sheet: UIViewController, _ call: CAPPluginCall, _ file: URL) -> Bool {
        guard var top = bridge?.viewController else {
            finish(call, file, Problem(code: "FAILED", message: "The app is not on the screen"))
            return false
        }
        while let next = top.presentedViewController, !next.isBeingDismissed { top = next }
        setCenteredPopover(sheet) // an iPad wants to know where the sheet comes from
        top.present(sheet, animated: true)
        return true
    }

    /// The file behind a path, if begin gave out exactly this path and the file is not finished yet.
    private func own(_ call: CAPPluginCall) throws -> URL {
        guard let path = call.getString("path"), let file = made[path] else {
            throw Problem(code: "UNKNOWN_FILE", message: "This is not a file that Kathrika is working on")
        }
        return file
    }

    /// The same file for the last step, out of the page's hands and under the name that it should have in the end.
    private func take(_ call: CAPPluginCall) throws -> URL {
        let file = try own(call)
        made[file.path] = nil
        let name = Self.safe(call.getString("name") ?? file.lastPathComponent)
        if name == file.lastPathComponent { return file }
        let new = file.deletingLastPathComponent().appendingPathComponent(name, isDirectory: false)
        do {
            try FileManager.default.moveItem(at: file, to: new)
        } catch {
            drop(file)
            throw error
        }
        return new
    }

    private func drop(_ file: URL) {
        made[file.path] = nil
        try? FileManager.default.removeItem(at: file.deletingLastPathComponent())
    }

    /// A file name without folders and control characters, and not too long (a Malayalam letter counts three bytes). The ending stays.
    static func safe(_ wish: String) -> String {
        let forbidden = "/\\:*?\"<>|".unicodeScalars
        var name = ""
        for letter in wish.unicodeScalars {
            let bad = letter.value < 32 || letter.value == 127 || forbidden.contains(letter)
            name.unicodeScalars.append(bad ? "_" : letter)
        }
        while let first = name.first, first == "." || first.isWhitespace { name.removeFirst() }
        while let last = name.last, last.isWhitespace { name.removeLast() }
        if name.isEmpty { return "Kathrika" }
        var start = name
        var ending = ""
        if let dot = name.lastIndex(of: "."), name.distance(from: dot, to: name.endIndex) <= 12 {
            start = String(name[..<dot])
            ending = String(name[dot...])
        }
        while start.utf8.count > 180 { start.removeLast() }
        return start + ending
    }
}

extension KathrikaPlugin: UIDocumentPickerDelegate {
    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        filesDialogClosed(nil)
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        filesDialogClosed(Problem(code: "CANCELLED", message: "The file was not saved"))
    }

    private func filesDialogClosed(_ problem: Error?) {
        guard let (call, file) = inFilesDialog else { return }
        inFilesDialog = nil
        finish(call, file, problem)
    }
}
