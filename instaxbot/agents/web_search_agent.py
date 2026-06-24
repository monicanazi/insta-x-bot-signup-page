from typing import Optional

from instaxbot.config import TAVILY_API_KEY


def web_search(query: str, max_results: int = 3) -> Optional[str]:
    if not TAVILY_API_KEY:
        return None
    try:
        from tavily import TavilyClient
        client = TavilyClient(api_key=TAVILY_API_KEY)
        response = client.search(
            query=query,
            max_results=max_results,
            search_depth="basic",
        )
        if not response or "results" not in response:
            return None
        results = response["results"]
        if not results:
            return None
        snippets = []
        for r in results[:max_results]:
            title = r.get("title", "")
            content = r.get("content", "")
            snippets.append(f"{title}: {content}" if title else content)
        return "\n\n".join(snippets)
    except Exception as e:
        return None


def search_and_summarize(query: str, max_results: int = 3) -> Optional[str]:
    raw = web_search(query, max_results)
    if not raw:
        return None
    try:
        import requests
        from instaxbot.config import DEEPSEEK_API_KEY, DEEPSEEK_API_URL, DEEPSEEK_MODEL
        if not DEEPSEEK_API_KEY:
            return raw[:500]
        resp = requests.post(
            f"{DEEPSEEK_API_URL}/chat/completions",
            json={
                "model": DEEPSEEK_MODEL,
                "messages": [
                    {
                        "role": "system",
                        "content": "Summarize the following search results in 3-4 lines. Be factual and concise.",
                    },
                    {"role": "user", "content": raw},
                ],
                "max_tokens": 200,
                "temperature": 0.3,
            },
            headers={
                "Authorization": f"Bearer {DEEPSEEK_API_KEY}",
                "Content-Type": "application/json",
            },
            timeout=15,
        )
        return resp.json()["choices"][0]["message"]["content"].strip()
    except Exception:
        return raw[:500]
