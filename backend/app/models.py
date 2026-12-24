from sqlalchemy import Column, Integer, String, Float, DateTime, Text, Enum as SAEnum
from sqlalchemy.sql import func
from app.database import Base
import enum

class OrderSide(str, enum.Enum):
    BUY = "BUY"
    SELL = "SELL"

class OrderStatus(str, enum.Enum):
    PENDING = "PENDING"
    OPEN = "OPEN"
    COMPLETE = "COMPLETE"
    CANCELLED = "CANCELLED"

class AppSetting(Base):
    __tablename__ = "app_settings"
    key   = Column(String, primary_key=True, index=True)
    value = Column(Text, nullable=False, default='')

class PaperOrder(Base):
    __tablename__ = "paper_orders"
    id = Column(Integer, primary_key=True, index=True)
    symbol = Column(String, nullable=False)
    instrument_type = Column(String, nullable=False)
    side = Column(SAEnum(OrderSide), nullable=False)
    quantity = Column(Integer, nullable=False)
    entry_price = Column(Float, nullable=False)
    exit_price = Column(Float, nullable=True)
    target_price = Column(Float, nullable=True)
    sl_price = Column(Float, nullable=True)
    status = Column(SAEnum(OrderStatus), default=OrderStatus.OPEN)
    order_type = Column(String, default='MARKET', server_default='MARKET')
    validity = Column(String, default='DAY', server_default='DAY')
    placed_at_price = Column(Float, nullable=True)
    pnl = Column(Float, nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    closed_at = Column(DateTime(timezone=True), nullable=True)

class BacktestResult(Base):
    __tablename__ = "backtest_results"
    id = Column(Integer, primary_key=True, index=True)
    symbol = Column(String, nullable=False)
    strategy = Column(String, nullable=False)
    start_date = Column(String, nullable=False)
    end_date = Column(String, nullable=False)
    total_trades = Column(Integer)
    winning_trades = Column(Integer)
    losing_trades = Column(Integer)
    win_rate = Column(Float)
    total_pnl = Column(Float)
    max_drawdown = Column(Float)
    sharpe_ratio = Column(Float, nullable=True)
    params = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
