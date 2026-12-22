import Capacitor
import Photos
import UIKit

/// The phone's side of src/platform/index.ts: a light tick under the finger, and finished files on their way to Photos, to Files or to another app.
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
        CAPPluginMethod(name: "saveToGallery", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "awake", returnType: CAPPluginReturnPromise)
    ]

    private struct Problem: Error {
        let code: String
        let message: String
    }

    /// Files are handled one after the other, away from the page and the screen. `made` is only touched there, `finger` and `inFilesDialog` only on the main queue.
    private let files = DispatchQueue(label: "app.kathrika.files", qos: .userInitiated, autoreleaseFrequency: .workItem)
    private let folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("Kathrika", isDirectory: true)
    private var made: [String: URL] = [:] // the files that the page is still filling
    private var pageLoads: NSKeyValueObservation?
    private var finger: UIImpactFeedbackGenerator?
    private var inFilesDialog: (call: CAPPluginCall, file: URL)?

    @objc override public func load() {
        files.async {
            try? FileManager.default.removeItem(at: self.folder) // from the last time, when the app was stopped halfway
        }
        // iOS stops a page that needs too much memory, and Capacitor loads it again. Nobody will finish the old page's files then.
        pageLoads = webView?.observe(\.isLoading, options: [.new]) { [weak self] _, change in
            guard let self = self, change.newValue == true else { return }
            self.files.async {
                for file in self.made.values { self.drop(file) }
            }
        }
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
