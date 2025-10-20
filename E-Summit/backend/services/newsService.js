import axios from 'axios';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Fetch news only for stocks in our database
export const fetchGeneralMarketNews = async () => {
  try {
    // Get all stock symbols from database
    const stocks = await prisma.stock.findMany({
      select: { symbol: true, name: true }
    });

    if (stocks.length === 0) {
      console.log('⚠️ No stocks found in database');
      return;
    }

    console.log(`📊 Fetching news for ${stocks.length} stocks...`);

    // Fetch news for each stock
    for (const stock of stocks.slice(0, 10)) { // Limit to first 10 to avoid API limits
      await fetchNewsForStock(stock.symbol);
      await new Promise(resolve => setTimeout(resolve, 1000)); // Rate limiting
    }

    console.log('✅ News update complete');
  } catch (error) {
    console.error('❌ Fetch market news error:', error.message);
  }
};

// Fetch news for specific stock
export const fetchNewsForStock = async (symbol) => {
  try {
    const API_KEY = process.env.NEWS_API_KEY;
    
    if (!API_KEY) {
      console.log('⚠️ NEWS_API_KEY not configured');
      return;
    }

    // Get stock details
    const stock = await prisma.stock.findFirst({
      where: { symbol }
    });

    if (!stock) {
      console.log(`⚠️ Stock ${symbol} not found in database`);
      return;
    }

    const response = await axios.get('https://newsapi.org/v2/everything', {
      params: {
        q: `${stock.name} OR ${symbol} stock`,
        language: 'en',
        sortBy: 'publishedAt',
        pageSize: 5,
        apiKey: API_KEY,
      },
    });

    const articles = response.data.articles;

    // Save to database
    for (const article of articles) {
      try {
        await prisma.news.upsert({
          where: {
            url: article.url,
          },
          update: {},
          create: {
            title: article.title,
            description: article.description || null,
            url: article.url,
            imageUrl: article.urlToImage || null,
            publishedAt: new Date(article.publishedAt),
            source: article.source.name,
            symbol: symbol, // Tag with stock symbol
          },
        });
      } catch (err) {
        // Skip duplicate or invalid articles
        console.log(`⚠️ Skipping article: ${article.title}`);
      }
    }

    console.log(`✅ Fetched ${articles.length} articles for ${symbol}`);
  } catch (error) {
    console.error(`❌ Fetch news for ${symbol} error:`, error.message);
  }
};