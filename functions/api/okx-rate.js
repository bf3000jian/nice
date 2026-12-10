const booksUrl = new URL('https://www.okx.cab/v3/c2c/tradingOrders/books');
booksUrl.search = new URLSearchParams({
  quoteCurrency: 'CNY',
  baseCurrency: 'USDT',
  side: 'sell',
  paymentMethod: 'aliPay',
  userType: 'all',
  showTrade: 'false',
  sortType: 'price_asc',
}).toString();

function reply(body, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function onRequestGet() {
  const url = new URL(booksUrl);
  url.searchParams.set('t', Date.now().toString());

  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) {
      console.warn('OKX C2C upstream status:', response.status);
      return reply({ error: 'upstream_error' }, 502);
    }

    const body = await response.json();
    if (body?.code !== 0 || !Array.isArray(body.data?.sell)) {
      console.warn('OKX C2C returned an invalid order book');
      return reply({ error: 'upstream_error' }, 502);
    }
    if (body.data.sell.length < 3) return reply({ error: 'insufficient_offers' }, 503);

    const price = body.data.sell[2]?.price;
    if (typeof price !== 'string' || !/^\d+(\.\d+)?$/.test(price) ||
        !Number.isFinite(Number(price)) || Number(price) <= 0) {
      return reply({ error: 'invalid_price' }, 502);
    }
    return reply({ price });
  } catch (error) {
    console.warn('OKX C2C request failed:', error.name, error.message);
    return error.name === 'TimeoutError'
      ? reply({ error: 'upstream_timeout' }, 504)
      : reply({ error: 'upstream_error' }, 502);
  }
}
