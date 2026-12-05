from google import genai
from google.genai.errors import ServerError, ClientError
try:
    from httpx import TimeoutException, NetworkError
except ImportError:
    from httpx2 import TimeoutException, NetworkError
