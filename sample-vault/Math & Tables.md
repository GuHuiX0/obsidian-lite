---
tags:
  - math/latex
  - reference
aliases:
  - 公式与表格
---

# Math & Tables 演示

返回主页：[[Welcome|回到欢迎页]]

## KaTeX 数学公式

爱因斯坦质能方程 $E = mc^2$ 与求和公式 $\sum_{i=1}^n x_i = x_1 + x_2 + \dots + x_n$ 可在行内流畅渲染，点击即可编辑源码。

块级公式（Display Math）：

$$
\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}, \qquad
A = \begin{pmatrix}
\cos\theta & -\sin\theta \\
\sin\theta & \cos\theta
\end{pmatrix}
$$

## Markdown 表格预览

点击表格任意单元格可直接定位到对应源码行进行编辑：

| 模块 | 实现技术 | 对齐测试 | 状态 |
| :--- | :---: | ---: | :--- |
| Live Preview | CodeMirror 6 + Lezer | 100% | 已完成 |
| 数学公式 | `KaTeX` 0.19 | $O(n)$ | 已完成 |
| 文件持久化 | `atomicWriteFile` | 0 DB | [[Projects/Architecture\|架构]] |

## 代码块高亮

```typescript
export function sum(values: number[]): number {
  return values.reduce((acc, cur) => acc + cur, 0)
}
```

```python
def fibonacci(n: int) -> list[int]:
    a, b = 0, 1
    out = []
    for _ in range(n):
        out.append(a)
        a, b = b, a + b
    return out
```

标签测试：#math/latex #reference
