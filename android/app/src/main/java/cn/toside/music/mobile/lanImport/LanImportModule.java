package cn.toside.music.mobile.lanImport;

import android.util.Log;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;

import java.io.BufferedInputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Enumeration;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class LanImportModule extends ReactContextBaseJavaModule {
  private static final String TAG = "LanImport";
  private static final int PORT = 8765;
  private static final int MAX_SCRIPT_SIZE = 2 * 1024 * 1024;
  private static final String EVENT_NAME = "lan-import";

  private final ReactApplicationContext reactContext;
  private ServerSocket serverSocket;
  private Thread serverThread;

  public LanImportModule(ReactApplicationContext reactContext) {
    super(reactContext);
    this.reactContext = reactContext;
  }

  @Override
  public String getName() {
    return "LanImportModule";
  }

  private String getLanIp() {
    try {
      Enumeration<NetworkInterface> ifs = NetworkInterface.getNetworkInterfaces();
      while (ifs != null && ifs.hasMoreElements()) {
        NetworkInterface ni = ifs.nextElement();
        if (!ni.isUp() || ni.isLoopback()) continue;
        Enumeration<InetAddress> addrs = ni.getInetAddresses();
        while (addrs.hasMoreElements()) {
          InetAddress addr = addrs.nextElement();
          if (!addr.isLoopbackAddress() && addr instanceof Inet4Address) {
            return addr.getHostAddress();
          }
        }
      }
    } catch (Exception e) {
      Log.e(TAG, "get ip error: " + e.getMessage());
    }
    return "127.0.0.1";
  }

  @ReactMethod
  public void startServer(Promise promise) {
    synchronized (this) {
      if (serverSocket != null) {
        promise.resolve("http://" + getLanIp() + ":" + PORT + "/");
        return;
      }
      try {
        serverSocket = new ServerSocket(PORT);
        final String address = "http://" + getLanIp() + ":" + PORT + "/";
        serverThread = new Thread(() -> {
          while (!Thread.currentThread().isInterrupted()) {
            try {
              Socket socket = serverSocket.accept();
              handle(socket);
            } catch (Exception e) {
              break;
            }
          }
        }, "LanImportServer");
        serverThread.start();
        Log.d(TAG, "server started: " + address);
        promise.resolve(address);
      } catch (Exception e) {
        serverSocket = null;
        promise.reject("ERR_SERVER", e.getMessage());
      }
    }
  }

  @ReactMethod
  public void stopServer() {
    synchronized (this) {
      try {
        if (serverThread != null) serverThread.interrupt();
        if (serverSocket != null) serverSocket.close();
      } catch (Exception ignored) {}
      serverSocket = null;
      serverThread = null;
    }
  }

  private void handle(Socket socket) {
    try (Socket s = socket;
         BufferedInputStream in = new BufferedInputStream(s.getInputStream());
         OutputStream out = s.getOutputStream()) {
      String requestLine = readLine(in);
      if (requestLine == null) return;
      String[] parts = requestLine.split(" ");
      if (parts.length < 2) return;
      String method = parts[0];
      String path = parts[1];
      int contentLength = 0;
      String contentType = "";
      String line;
      while ((line = readLine(in)) != null && !line.isEmpty()) {
        String[] kv = line.split(":", 2);
        if (kv.length == 2) {
          String key = kv[0].trim().toLowerCase();
          if (key.equals("content-length")) {
            try { contentLength = Integer.parseInt(kv[1].trim()); } catch (NumberFormatException ignored) {}
          } else if (key.equals("content-type")) {
            contentType = kv[1].trim();
          }
        }
      }
      byte[] body = contentLength > 0 ? readBody(in, contentLength) : new byte[0];

      if ("GET".equals(method) && (path.equals("/") || path.equals("/index.html"))) {
        writeHtml(out, INDEX_HTML, 200);
      } else if ("POST".equals(method) && path.equals("/upload")) {
        String[] parsed = parseJs(body, contentType);
        if (parsed != null) {
          WritableMap params = Arguments.createMap();
          params.putString("name", parsed[0]);
          params.putString("script", parsed[1]);
          reactContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
            .emit(EVENT_NAME, params);
          writeHtml(out, SUCCESS_HTML, 200);
        } else {
          writeHtml(out, FAIL_HTML, 200);
        }
      } else {
        writeHtml(out, "Not Found", 404);
      }
    } catch (Exception e) {
      Log.e(TAG, "handle error: " + e.getMessage());
    }
  }

  private String readLine(BufferedInputStream in) throws java.io.IOException {
    StringBuilder sb = new StringBuilder();
    int prev = -1;
    int c;
    while ((c = in.read()) != -1) {
      if (c == '\n') break;
      if (c != '\r') sb.append((char) c);
      prev = c;
    }
    if (sb.length() == 0 && c == -1) return null;
    return sb.toString();
  }

  private byte[] readBody(BufferedInputStream in, int length) throws java.io.IOException {
    byte[] buffer = new byte[length];
    int offset = 0;
    while (offset < length) {
      int read = in.read(buffer, offset, length - offset);
      if (read == -1) break;
      offset += read;
    }
    if (offset < length) {
      byte[] trimmed = new byte[offset];
      System.arraycopy(buffer, 0, trimmed, 0, offset);
      return trimmed;
    }
    return buffer;
  }

  /** @return [filename, script] or null */
  private String[] parseJs(byte[] body, String contentType) {
    if (body == null || body.length == 0) return null;
    String boundary = null;
    if (contentType != null) {
      for (String p : contentType.split(";")) {
        String t = p.trim();
        if (t.startsWith("boundary=")) boundary = t.substring("boundary=".length());
      }
    }
    if (boundary == null) return null;
    String bodyStr = new String(body, StandardCharsets.UTF_8);
    String delimiter = "--" + boundary;
    String[] sections = bodyStr.split(java.util.regex.Pattern.quote(delimiter));
    Pattern namePattern = Pattern.compile("filename=\"([^\"]*)\"");
    for (String section : sections) {
      int headerEnd = section.indexOf("\r\n\r\n");
      if (headerEnd < 0) continue;
      String headers = section.substring(0, headerEnd);
      Matcher matcher = namePattern.matcher(headers);
      if (!matcher.find()) continue;
      String filename = matcher.group(1);
      if (filename == null || !filename.toLowerCase().endsWith(".js")) continue;
      String content = section.substring(headerEnd + 4);
      if (content.endsWith("\r\n")) content = content.substring(0, content.length() - 2);
      if (content.length() > MAX_SCRIPT_SIZE) continue;
      return new String[]{ filename, content };
    }
    return null;
  }

  private void writeHtml(OutputStream out, String html, int status) throws java.io.IOException {
    byte[] bytes = html.getBytes(StandardCharsets.UTF_8);
    String header = "HTTP/1.1 " + status + " OK\r\n" +
      "Content-Type: text/html; charset=utf-8\r\n" +
      "Content-Length: " + bytes.length + "\r\n" +
      "Connection: close\r\n\r\n";
    out.write(header.getBytes(StandardCharsets.UTF_8));
    out.write(bytes);
    out.flush();
  }

  private static final String INDEX_HTML =
    "<!doctype html><html><head><meta charset=\"utf-8\">" +
    "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
    "<title>导入自定义源</title>" +
    "<style>body{font-family:sans-serif;padding:24px;max-width:520px;margin:auto;color:#222}" +
    "h3{font-size:18px}input{width:100%;padding:10px;font-size:16px;box-sizing:border-box}" +
    "button{margin-top:16px;padding:12px 22px;font-size:16px;background:#07c160;color:#fff;border:none;border-radius:6px}</style>" +
    "</head><body><h3>导入自定义源（.js）</h3>" +
    "<p>选择手机本地的 .js 自定义源文件，上传后将自动添加到车机应用。</p>" +
    "<form method=\"post\" action=\"/upload\" enctype=\"multipart/form-data\">" +
    "<input type=\"file\" name=\"file\" accept=\".js,text/javascript\" required>" +
    "<p><button type=\"submit\">上传到车机</button></p>" +
    "</form></body></html>";

  private static final String SUCCESS_HTML =
    "<!doctype html><html><head><meta charset=\"utf-8\">" +
    "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
    "<title>导入成功</title>" +
    "<style>body{font-family:sans-serif;padding:24px;max-width:520px;margin:auto;text-align:center;color:#222}" +
    "a{font-size:15px}</style></head><body><h3>导入成功，请返回车机查看</h3>" +
    "<p><a href=\"/\">继续上传其他源</a></p></body></html>";

  private static final String FAIL_HTML =
    "<!doctype html><html><head><meta charset=\"utf-8\">" +
    "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
    "<title>导入失败</title>" +
    "<style>body{font-family:sans-serif;padding:24px;max-width:520px;margin:auto;text-align:center;color:#222}</style>" +
    "</head><body><h3>未识别到有效的 .js 源文件</h3>" +
    "<p><a href=\"/\">返回重试</a></p></body></html>";
}
