import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
const prisma = new PrismaClient();

// Buy stock
router.post('/buy', authenticateToken, async (req, res) => {
  try {
    const { stockId, quantity, price } = req.body;
    const userId = req.user.userId;

    if (quantity <= 0) {
      return res.status(400).json({ error: 'Invalid quantity' });
    }

    const totalAmount = price * quantity;

    // Get user
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (user.balance < totalAmount) {
      return res.status(400).json({ error: 'Insufficient balance' });
    }

    // Create transaction
    const transaction = await prisma.transaction.create({
      data: {
        userId,
        stockId,
        type: 'BUY',
        quantity,
        price,
        totalAmount,
      },
      include: {
        stock: true,
      },
    });

    // Update or create holding
    const existingHolding = await prisma.holding.findFirst({
      where: { userId, stockId },
    });

    if (existingHolding) {
      const newQuantity = existingHolding.quantity + quantity;
      const newAveragePrice =
        (existingHolding.averagePrice * existingHolding.quantity + totalAmount) /
        newQuantity;

      await prisma.holding.update({
        where: { id: existingHolding.id },
        data: {
          quantity: newQuantity,
          averagePrice: newAveragePrice,
        },
      });
    } else {
      await prisma.holding.create({
        data: {
          userId,
          stockId,
          quantity,
          averagePrice: price,
        },
      });
    }

    // Update user balance
    await prisma.user.update({
      where: { id: userId },
      data: { balance: user.balance - totalAmount },
    });

    // Update portfolio value
    await updatePortfolioValue(userId);

    res.status(201).json(transaction);
  } catch (error) {
    console.error('Buy transaction error:', error);
    res.status(500).json({ error: 'Failed to complete purchase' });
  }
});

// Sell stock
router.post('/sell', authenticateToken, async (req, res) => {
  try {
    const { stockId, quantity, price } = req.body;
    const userId = req.user.userId;

    if (quantity <= 0) {
      return res.status(400).json({ error: 'Invalid quantity' });
    }

    // Check holding
    const holding = await prisma.holding.findFirst({
      where: { userId, stockId },
    });

    if (!holding || holding.quantity < quantity) {
      return res.status(400).json({ error: 'Insufficient shares' });
    }

    const totalAmount = price * quantity;

    // Create transaction
    const transaction = await prisma.transaction.create({
      data: {
        userId,
        stockId,
        type: 'SELL',
        quantity,
        price,
        totalAmount,
      },
      include: {
        stock: true,
      },
    });

    // Update holding
    if (holding.quantity === quantity) {
      await prisma.holding.delete({
        where: { id: holding.id },
      });
    } else {
      await prisma.holding.update({
        where: { id: holding.id },
        data: {
          quantity: holding.quantity - quantity,
        },
      });
    }

    // Update user balance
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    await prisma.user.update({
      where: { id: userId },
      data: { balance: user.balance + totalAmount },
    });

    // Update portfolio value
    await updatePortfolioValue(userId);

    res.status(201).json(transaction);
  } catch (error) {
    console.error('Sell transaction error:', error);
    res.status(500).json({ error: 'Failed to complete sale' });
  }
});

// Get transaction history
router.get('/history', authenticateToken, async (req, res) => {
  try {
    const transactions = await prisma.transaction.findMany({
      where: { userId: req.user.userId },
      include: {
        stock: {
          select: {
            symbol: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(transactions);
  } catch (error) {
    console.error('Get history error:', error);
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

// Get transactions for a specific stock
router.get('/stock/:stockId', authenticateToken, async (req, res) => {
  try {
    const transactions = await prisma.transaction.findMany({
      where: {
        userId: req.user.userId,
        stockId: parseInt(req.params.stockId),
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(transactions);
  } catch (error) {
    console.error('Get stock transactions error:', error);
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});

// Helper function to update portfolio value
async function updatePortfolioValue(userId) {
  try {
    const holdings = await prisma.holding.findMany({
      where: { userId },
      include: { stock: true },
    });

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    const holdingsValue = holdings.reduce(
      (sum, h) => sum + h.stock.currentPrice * h.quantity,
      0
    );

    const totalInvested = holdings.reduce(
      (sum, h) => sum + h.averagePrice * h.quantity,
      0
    );

    const portfolioValue = user.balance + holdingsValue;
    const profitLoss = holdingsValue - totalInvested;

    await prisma.user.update({
      where: { id: userId },
      data: {
        portfolioValue,
        profitLoss,
      },
    });
  } catch (error) {
    console.error('Update portfolio value error:', error);
  }
}

export default router;