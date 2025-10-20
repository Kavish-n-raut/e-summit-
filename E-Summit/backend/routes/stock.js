import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken, requireAdmin } from '../middleware/auth.js';
import { fetchNewsForStock } from '../services/newsService.js';

const router = express.Router();
const prisma = new PrismaClient();

// Get all stocks
router.get('/', async (req, res) => {
  try {
    const { search, sector } = req.query;

    const where = {};

    if (search) {
      where.OR = [
        { symbol: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (sector) {
      where.sector = sector;
    }

    const stocks = await prisma.stock.findMany({
      where,
      orderBy: { symbol: 'asc' },
    });

    console.log(`✅ Stocks fetched: ${stocks.length}`);
    res.json(stocks);
  } catch (error) {
    console.error('❌ Get stocks error:', error);
    res.status(500).json({ error: 'Failed to fetch stocks' });
  }
});

// Get stock by ID
router.get('/:id', async (req, res) => {
  try {
    const stock = await prisma.stock.findUnique({
      where: { id: parseInt(req.params.id) },
    });

    if (!stock) {
      return res.status(404).json({ error: 'Stock not found' });
    }

    res.json(stock);
  } catch (error) {
    console.error('❌ Get stock error:', error);
    res.status(500).json({ error: 'Failed to fetch stock' });
  }
});

// Get stock by symbol
router.get('/symbol/:symbol', async (req, res) => {
  try {
    const stock = await prisma.stock.findUnique({
      where: { symbol: req.params.symbol.toUpperCase() },
    });

    if (!stock) {
      return res.status(404).json({ error: 'Stock not found' });
    }

    res.json(stock);
  } catch (error) {
    console.error('❌ Get stock by symbol error:', error);
    res.status(500).json({ error: 'Failed to fetch stock' });
  }
});

// Create stock (admin only)
router.post('/', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { symbol, name, sector, currentPrice } = req.body;

    if (!symbol || !name || !currentPrice) {
      return res.status(400).json({ error: 'Symbol, name, and price are required' });
    }

    // Check if stock already exists
    const existing = await prisma.stock.findUnique({
      where: { symbol: symbol.toUpperCase() },
    });

    if (existing) {
      return res.status(400).json({ error: 'Stock with this symbol already exists' });
    }

    const stock = await prisma.stock.create({
      data: {
        symbol: symbol.toUpperCase(),
        name,
        sector: sector || null,
        currentPrice: parseFloat(currentPrice),
        change: 0,
        changePercent: 0,
      },
    });

    console.log('✅ Stock created:', stock.symbol);

    // Fetch news for new stock in background
    fetchNewsForStock(stock.symbol).catch(err => 
      console.error('Failed to fetch news:', err)
    );

    res.status(201).json(stock);
  } catch (error) {
    console.error('❌ Create stock error:', error);
    res.status(500).json({ error: 'Failed to create stock' });
  }
});

// Update stock (admin only)
router.put('/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { symbol, name, sector, currentPrice } = req.body;
    const stockId = parseInt(req.params.id);

    const updateData = {};
    if (symbol) updateData.symbol = symbol.toUpperCase();
    if (name) updateData.name = name;
    if (sector !== undefined) updateData.sector = sector || null;
    if (currentPrice) {
      const oldStock = await prisma.stock.findUnique({ where: { id: stockId } });
      const newPrice = parseFloat(currentPrice);
      const change = newPrice - oldStock.currentPrice;
      const changePercent = (change / oldStock.currentPrice) * 100;
      
      updateData.currentPrice = newPrice;
      updateData.change = change;
      updateData.changePercent = changePercent;
    }

    const stock = await prisma.stock.update({
      where: { id: stockId },
      data: updateData,
    });

    console.log('✅ Stock updated:', stock.symbol);
    res.json(stock);
  } catch (error) {
    console.error('❌ Update stock error:', error);
    res.status(500).json({ error: 'Failed to update stock' });
  }
});

// Delete stock (admin only)
router.delete('/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const stockId = parseInt(req.params.id);

    // Check if stock has holdings
    const holdings = await prisma.holding.findFirst({
      where: { stockId },
    });

    if (holdings) {
      return res.status(400).json({ 
        error: 'Cannot delete stock with existing holdings' 
      });
    }

    await prisma.stock.delete({
      where: { id: stockId },
    });

    console.log('✅ Stock deleted:', stockId);
    res.json({ message: 'Stock deleted successfully' });
  } catch (error) {
    console.error('❌ Delete stock error:', error);
    res.status(500).json({ error: 'Failed to delete stock' });
  }
});

export default router;