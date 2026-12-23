import Capacitor
import GoogleMobileAds
import UIKit
import UserMessagingPlatform

/// The phone's side of src/ui/ads.tsx: Google's banner, in the room that the page keeps free for it, and an ad over the whole screen.
///
/// Where and when there may be one is the page's business. The numbers of the ads come from ads.xcconfig, by way of Info.plist. A build without numbers has
/// no ads, and a test build ("Debug") always shows Google's test ads.
///
/// Everything below is only touched on the main queue.
@objc(AdsPlugin)
public class AdsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AdsPlugin"
    public let jsName = "KathrikaAds"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "look", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ask", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "choices", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "begin", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "size", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "banner", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "fetchFull", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "dropFull", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showFull", returnType: CAPPluginReturnPromise)
    ]

    private static let app = "GADApplicationIdentifier", bannerKey = "KathrikaAdsBanner", fullKey = "KathrikaAdsFull"
    /// Google takes no money for a full-screen ad that is older than an hour.
    private static let stale: TimeInterval = 55 * 60

    private var strip: BannerView?
    private var wide = 0
    private var here = false // the banner has an ad in it
    private var full: InterstitialAd?
    private var since = Date.distantPast
    private var asked = 0 // goes up with every full-screen ad that is asked for or no longer wanted, so that a late one is not kept
    private var showing: (ad: InterstitialAd, call: CAPPluginCall)?

    /// Whether this build has ads at all, whether the person has to be asked first (only in some countries), and whether they can change their answer.
    @objc func look(_ call: CAPPluginCall) {
        if number(Self.app).isEmpty || (number(Self.bannerKey).isEmpty && number(Self.fullKey).isEmpty) {
            call.resolve(["has": false])
            return
        }
        DispatchQueue.main.async {
            ConsentInformation.shared.requestConsentInfoUpdate(with: RequestParameters(), completionHandler: { problem in
                DispatchQueue.main.async { call.resolve(self.state(problem)) }
            })
        }
    }

    /// Google's own questions about privacy, with the answers going to Google.
    @objc func ask(_ call: CAPPluginCall) {
        onScreen(call) { screen in
            Task { @MainActor in
                do {
                    try await ConsentForm.loadAndPresentIfRequired(from: screen)
                    call.resolve(self.state(nil))
                } catch {
                    call.resolve(self.state(error))
                }
            }
        }
    }

    /// The same questions once more, from the settings.
    @objc func choices(_ call: CAPPluginCall) {
        onScreen(call) { screen in
            Task { @MainActor in
                do {
                    try await ConsentForm.presentPrivacyOptionsForm(from: screen)
                    call.resolve(self.state(nil))
                } catch {
                    call.resolve(self.state(error))
                }
            }
        }
    }

    private func state(_ problem: Error?) -> [String: Any] {
        let rights = ConsentInformation.shared
        return [
            "has": true,
            "small": !number(Self.bannerKey).isEmpty, // without its number there is no small ad, and the page keeps no room for one
            "ask": rights.consentStatus == ConsentStatus.required && rights.formStatus == FormStatus.available,
            "may": rights.canRequestAds,
            "choices": rights.privacyOptionsRequirementStatus == PrivacyOptionsRequirementStatus.required,
            "why": problem?.localizedDescription ?? ""
        ]
    }

    /// Wakes Google's part.
    @objc func begin(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            // only ads that are fit for everybody
            MobileAds.shared.requestConfiguration.maxAdContentRating = GADMaxAdContentRating.general
            MobileAds.shared.start { _ in
                call.resolve([:])
            }
        }
    }

    /// How high a banner of this width gets. The page keeps that much room before the ad is there.
    @objc func size(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["h": Int(self.sizeFor(call.getInt("w") ?? 320).size.height.rounded(.up))])
        }
    }

    private func sizeFor(_ width: Int) -> AdSize {
        return currentOrientationAnchoredAdaptiveBanner(width: CGFloat(width))
    }

    /// on: false takes the banner away, seen: false hides it for a while. Otherwise it goes to where the page has made room (x, y, w, h as the page counts
    /// them, which is also how iOS counts), and is fetched if there is none yet.
    @objc func banner(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let on = call.getBool("on") ?? false, seen = call.getBool("seen") ?? true, w = call.getInt("w") ?? 0
            if !on || (seen && w != self.wide) { self.takeAway() } // another width: the phone was turned
            if on && seen && !self.number(Self.bannerKey).isEmpty {
                if self.strip == nil { self.fetchBanner(w) }
                if let view = self.strip {
                    let x = CGFloat(call.getInt("x") ?? 0), y = CGFloat(call.getInt("y") ?? 0), h = CGFloat(call.getInt("h") ?? 0), own = view.adSize.size
                    view.frame = CGRect(x: x + (CGFloat(w) - own.width) / 2, y: y + (h - own.height) / 2, width: own.width, height: own.height)
                }
            }
            self.strip?.isHidden = !seen
            call.resolve([:])
        }
    }

    private func fetchBanner(_ width: Int) {
        guard let screen = bridge?.viewController else { return }
        let view = BannerView(adSize: sizeFor(width))
        view.adUnitID = number(Self.bannerKey)
        view.rootViewController = screen
        view.delegate = self
        screen.view.addSubview(view)
        strip = view
        wide = width
        here = false
        view.load(Request())
    }

    private func takeAway() {
        strip?.delegate = nil
        strip?.removeFromSuperview()
        strip = nil
        wide = 0
    }

    /// Gets the ad for the whole screen, for a moment later.
    @objc func fetchFull(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let id = self.number(Self.fullKey)
            if id.isEmpty || self.fresh != nil {
                call.resolve(["ready": self.fresh != nil])
                return
            }
            self.asked += 1
            let mine = self.asked
            InterstitialAd.load(with: id, request: Request(), completionHandler: { ad, problem in
                DispatchQueue.main.async {
                    if let ad = ad, mine == self.asked {
                        ad.fullScreenContentDelegate = self
                        self.full = ad
                        self.since = Date()
                    }
                    call.resolve(["ready": ad != nil && mine == self.asked, "why": problem?.localizedDescription ?? ""])
                }
            })
        }
    }

    /// Nobody waits for it any more. While somebody edits, no ad is kept.
    @objc func dropFull(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.asked += 1
            self.full = nil
            call.resolve([:])
        }
    }

    private var fresh: InterstitialAd? {
        return Date().timeIntervalSince(since) < Self.stale ? full : nil
    }

    /// Shows it, and answers when the person has closed it, or at once if there is none.
    @objc func showFull(_ call: CAPPluginCall) {
        onScreen(call) { screen in
            let ready = self.fresh
            self.full = nil
            guard let ad = ready, self.showing == nil, UIApplication.shared.applicationState == .active else {
                call.resolve(["shown": false])
                return
            }
            self.showing = (ad, call)
            ad.present(from: screen)
        }
    }

    private func over(_ shown: Bool, _ why: String) {
        let call = showing?.call
        showing = nil
        call?.resolve(["shown": shown, "why": why])
    }

    /// One of the three numbers of this build. Empty when there is none.
    private func number(_ key: String) -> String {
        return ((Bundle.main.object(forInfoDictionaryKey: key) as? String) ?? "").trimmingCharacters(in: .whitespaces)
    }

    private func onScreen(_ call: CAPPluginCall, _ job: @escaping (UIViewController) -> Void) {
        DispatchQueue.main.async {
            guard let screen = self.bridge?.viewController else {
                call.reject("The app is not on the screen")
                return
            }
            job(screen)
        }
    }
}

extension AdsPlugin: BannerViewDelegate {
    public func bannerViewDidReceiveAd(_ bannerView: BannerView) {
        guard bannerView === strip else { return }
        here = true
        notifyListeners("banner", data: ["here": true])
    }

    public func bannerView(_ bannerView: BannerView, didFailToReceiveAdWithError error: Error) {
        guard bannerView === strip, !here else { return } // no longer wanted, or only the next ad did not come: the last one stays
        takeAway()
        notifyListeners("banner", data: ["here": false, "why": error.localizedDescription])
    }
}

extension AdsPlugin: FullScreenContentDelegate {
    public func adDidDismissFullScreenContent(_ ad: FullScreenPresentingAd) {
        over(true, "")
    }

    public func ad(_ ad: FullScreenPresentingAd, didFailToPresentFullScreenContentWithError error: Error) {
        over(false, error.localizedDescription)
    }
}
