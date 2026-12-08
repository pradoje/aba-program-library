import Foundation

enum RemoteIndexFetcher {
    struct BadResponse: Error {}

    /// Downloads the published programs.json. Sends no identifiers and no analytics.
    @Sendable
    static func fetch(_ url: URL) async throws -> Data {
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { throw BadResponse() }
        return data
    }
}
