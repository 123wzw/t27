## 1. Architecture Design

```mermaid
graph TD
    subgraph Frontend["前端 (React + TypeScript)"]
        A1["React App"]
        A2["Three.js 渲染引擎"]
        A3["PLYLoader 点云加载"]
        A4["BufferGeometry 点云渲染"]
        A5["选择工具 (框选/套索)"]
        A6["WebSocket 客户端"]
        A7["Zustand 状态管理"]
    end

    subgraph Backend["后端 (Node.js + Express + WebSocket)"]
        B1["Express HTTP Server"]
        B2["WebSocket Server (ws)"]
        B3["删除点消息处理器"]
        B4["客户端连接管理"]
        B5["广播服务"]
    end

    subgraph Data["数据层"]
        C1["PLY点云文件 (50万+点)"]
        C2["内存中的删除点坐标集合"]
    end

    A1 --> A2
    A1 --> A5
    A1 --> A6
    A1 --> A7
    A2 --> A3
    A2 --> A4
    A3 --> C1
    A5 --> A4
    A6 --> B2
    B2 --> B3
    B3 --> B4
    B3 --> B5
    B4 --> C2
    B5 --> A6
```

## 2. Technology Description

- **前端**: React@18 + TypeScript + Vite + TailwindCSS@3
- **状态管理**: Zustand
- **3D引擎**: three@0.160.0 + @types/three
- **点云加载**: three/examples/jsm/loaders/PLYLoader
- **选择算法**: GPU加速的点云拾取，射线检测 + 视锥体剔除
- **WebSocket客户端**: 浏览器原生 WebSocket API
- **后端**: Node.js + Express@4 + ws@8.16.0 (WebSocket库)
- **数据存储**: 内存存储删除点坐标（可扩展到持久化）
- **图标**: lucide-react

## 3. Route Definitions

| Route | Purpose |
|-------|---------|
| / | 点云编辑器主页面 |
| /api/pointcloud | 获取点云文件元数据 |
| /api/deleted-points | 获取已删除点坐标列表 (GET) |
| /api/delete-points | 提交删除点坐标 (POST) |
| ws:///ws | WebSocket实时同步连接 |

## 4. API Definitions (if backend exists)

### 类型定义

```typescript
// shared/types.ts

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export interface DeletePointsRequest {
  points: Point3D[];
  clientId: string;
  timestamp: number;
}

export interface DeletePointsBroadcast {
  type: 'points_deleted';
  points: Point3D[];
  clientId: string;
  timestamp: number;
}

export interface SyncMessage {
  type: 'sync';
  deletedPoints: Point3D[];
}

export interface ConnectionAck {
  type: 'connection_ack';
  clientId: string;
  totalPoints: number;
  deletedCount: number;
}

export type WebSocketMessage = DeletePointsBroadcast | SyncMessage | ConnectionAck;
```

### REST API

**GET /api/deleted-points**
- 响应: `{ deletedPoints: Point3D[], count: number }`

**POST /api/delete-points**
- 请求体: `{ points: Point3D[], clientId: string }`
- 响应: `{ success: true, count: number }`

### WebSocket 消息

1. **客户端发送**:
```json
{
  "type": "delete_points",
  "points": [{ "x": 1.0, "y": 2.0, "z": 3.0 }],
  "clientId": "uuid"
}
```

2. **服务器广播**:
```json
{
  "type": "points_deleted",
  "points": [{ "x": 1.0, "y": 2.0, "z": 3.0 }],
  "clientId": "uuid",
  "timestamp": 1234567890
}
```

## 5. Server Architecture Diagram (if backend exists)

```mermaid
graph TD
    subgraph Server["Node.js Server"]
        HTTP["Express HTTP Server"]
        WS["WebSocket Server (ws)"]
        
        subgraph Controllers["控制器层"]
            C1["点云文件控制器"]
            C2["删除点API控制器"]
        end
        
        subgraph Services["服务层"]
            S1["WebSocket连接管理服务"]
            S2["删除点广播服务"]
            S3["点坐标匹配服务"]
        end
        
        subgraph Store["存储层"]
            M1["内存点云元数据存储"]
            M2["删除点坐标集合 (Set)"]
        end
    end

    HTTP --> C1
    HTTP --> C2
    WS --> S1
    C2 --> S2
    S1 --> M2
    S2 --> M2
    S2 --> WS
    S3 --> M2
```

## 6. Data Model (if applicable)

### 6.1 Data Model Definition

```mermaid
erDiagram
    POINT_CLOUD {
        string file_path
        int total_points
        string format "PLY"
        float bounds_min_x
        float bounds_min_y
        float bounds_min_z
        float bounds_max_x
        float bounds_max_y
        float bounds_max_z
    }
    
    DELETED_POINT {
        float x
        float y
        float z
        string client_id
        datetime deleted_at
    }
    
    CLIENT {
        string id "UUID"
        string ip_address
        datetime connected_at
        datetime last_active
    }
```

### 6.2 数据结构说明

**删除点坐标存储**:
- 使用 `Set<string>` 存储已删除点的坐标哈希值（如 `"x,y,z"` 字符串）
- 用于快速判断点是否已删除，时间复杂度 O(1)
- 坐标匹配使用四舍五入到小数点后3位进行比较

**点云数据**:
- 前端使用 `Float32BufferAttribute` 存储位置数据
- 使用 `Uint8BufferAttribute` 存储颜色数据
- 删除点通过设置可见性掩码或重建BufferAttribute实现

## 7. 关键技术实现要点

### 7.1 高性能点云渲染
- 使用 `THREE.BufferGeometry` 而非 `Geometry`
- 50万+点使用 `Float32Array` 存储位置和颜色数据
- 开启 `frustumCulled = true` 优化渲染性能
- 使用 `PointsMaterial` 配合 `sizeAttenuation` 控制点大小

### 7.2 点选择算法
- **框选**: 构建2D矩形区域，将所有点投影到屏幕空间，检测是否在矩形内
- **套索**: 使用射线检测或Canvas像素级拾取
- 优化: 只对可见视锥体内的点进行检测

### 7.3 删除点同步
- 前端删除点后立即本地更新视觉效果（乐观更新）
- WebSocket广播使用增量更新，只发送删除的点坐标
- 客户端接收广播后，从本地BufferGeometry中移除对应点
- 使用坐标哈希快速匹配，避免线性搜索

### 7.4 项目结构

```
src/
├── components/
│   ├── PointCloudViewer.tsx    # Three.js点云渲染组件
│   ├── Toolbar.tsx             # 顶部工具栏
│   ├── StatusBar.tsx           # 底部状态栏
│   └── SelectionOverlay.tsx    # 选择框/套索覆盖层
├── hooks/
│   ├── useThreeScene.ts        # Three.js场景管理Hook
│   ├── usePointSelection.ts    # 点选择逻辑Hook
│   └── useWebSocket.ts         # WebSocket连接Hook
├── store/
│   └── usePointCloudStore.ts   # Zustand状态管理
├── utils/
│   ├── pointCloud.ts           # 点云处理工具函数
│   ├── geometry.ts             # 几何计算工具
│   └── hash.ts                 # 坐标哈希工具
├── types/
│   └── index.ts                # TypeScript类型定义
├── pages/
│   └── Editor.tsx              # 编辑器主页面
└── App.tsx

api/
├── server.ts                   # Express + WebSocket服务器
├── websocket/
│   └── handler.ts              # WebSocket消息处理器
├── routes/
│   └── points.ts               # 删除点API路由
└── store/
    └── deletedPoints.ts        # 删除点内存存储
```
