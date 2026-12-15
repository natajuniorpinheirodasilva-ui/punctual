"""Import once per script: keeps the connection open, as a browser does. urllib always sends "Connection: close"; the API
then closes without reading the body of a write it refuses (401, 403, 413), and Windows drops the answer."""
import http.client

plain = http.client.HTTPConnection.putheader


def keep_open(self, header, *values):
    if str(header).lower() != "connection":
        plain(self, header, *values)


http.client.HTTPConnection.putheader = keep_open
