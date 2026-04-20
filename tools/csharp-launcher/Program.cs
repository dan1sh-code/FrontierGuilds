using System.Net;
using System.Text;

var projectRoot = ResolveProjectRoot();
var prefix = "http://127.0.0.1:8010/";

using var listener = new HttpListener();
listener.Prefixes.Add(prefix);
listener.Start();

Console.WriteLine("Frontier Guilds C# launcher aktif.");
Console.WriteLine($"Serving: {projectRoot}");
Console.WriteLine($"Open: {prefix}");
Console.WriteLine("Tekan Ctrl+C untuk berhenti.");

while (true)
{
    var context = await listener.GetContextAsync();
    _ = Task.Run(() => HandleRequestAsync(context, projectRoot));
}

static string ResolveProjectRoot()
{
    var current = AppContext.BaseDirectory;
    var candidates = new[]
    {
        Path.GetFullPath(Path.Combine(current, "../../../..")),
        Path.GetFullPath(Path.Combine(current, "../../..")),
        Directory.GetCurrentDirectory(),
    };

    return candidates.First(path => File.Exists(Path.Combine(path, "index.html")));
}

static async Task HandleRequestAsync(HttpListenerContext context, string projectRoot)
{
    var requestPath = context.Request.Url?.AbsolutePath ?? "/";
    var relativePath = requestPath == "/" ? "index.html" : requestPath.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
    var fullPath = Path.GetFullPath(Path.Combine(projectRoot, relativePath));

    if (!fullPath.StartsWith(projectRoot, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullPath))
    {
      context.Response.StatusCode = 404;
      await WriteTextAsync(context.Response, "Not Found", "text/plain; charset=utf-8");
      return;
    }

    var bytes = await File.ReadAllBytesAsync(fullPath);
    context.Response.StatusCode = 200;
    context.Response.ContentType = GetContentType(fullPath);
    context.Response.ContentLength64 = bytes.Length;
    await context.Response.OutputStream.WriteAsync(bytes);
    context.Response.Close();
}

static async Task WriteTextAsync(HttpListenerResponse response, string content, string contentType)
{
    var bytes = Encoding.UTF8.GetBytes(content);
    response.ContentType = contentType;
    response.ContentLength64 = bytes.Length;
    await response.OutputStream.WriteAsync(bytes);
    response.Close();
}

static string GetContentType(string path)
{
    return Path.GetExtension(path).ToLowerInvariant() switch
    {
        ".html" => "text/html; charset=utf-8",
        ".css" => "text/css; charset=utf-8",
        ".js" => "application/javascript; charset=utf-8",
        ".svg" => "image/svg+xml",
        ".png" => "image/png",
        ".json" => "application/json; charset=utf-8",
        ".md" => "text/markdown; charset=utf-8",
        _ => "application/octet-stream",
    };
}
