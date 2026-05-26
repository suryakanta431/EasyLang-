# MyLang Compiler

  An online IDE/compiler for the custom MyLang programming language.

  ## Prerequisites

  - [Node.js](https://nodejs.org/) v18 or higher
  - npm (comes with Node.js)

  ## Setup & Run

  ```bash
  # 1. Install dependencies
  npm install

  # 2. Start development server
  npm run dev
  ```

  Then open http://localhost:5173 in your browser.

  ## Build for Production

  ```bash
  npm run build
  npm run preview
  ```

  ## MyLang Syntax

  The core MyLang statements (as used by the IDE):

  ```
  // Input declarations
  input number a            # to declare a numeric variable
  input character c         # to declare a character
  input word w              # to declare a word
  input sentence s          # to declare a sentence

  // Ask + receive user input
  ask ("enter a number %number", a)
  user input number a

  // Arrays - declaration & input
  input array a = [size]     # declare array `a` with given size placeholder
  user input array a = [size]

  // Array operations added
  set a[0] = 5               # set element at index 0 to 5
  set a[index] = expression  # index can be an expression that evaluates to a number
  push a, 10                 # append value 10 to the end of array `a`
  pop a                      # remove last element from `a` and print it
  reverse array a            # reverse array `a` in-place
  length(a)                  # returns the length (use inside expressions where supported)

  // Output
  output (a)                 # prints whole array as [elem1, elem2, ...]
  output ("Message", a)     # prints message and array/value
  output (a[0])              # print single element at index 0

  // Sorting
  sort array a               # ascending (default)
  sort array a descending    # descending
  sort array ascending a     # alternate order accepted

  // Variable assignment
  set result = a + b * 2

  // Operators: + - * / % ^ > < >= <= == !=
  ```

  ## MyLang Examples

  Example 1: simple number input and arithmetic
  ```
  ask ("Enter first number %number", a)
  user input number a
  ask ("Enter second number %number", b)
  user input number b
  output ("Sum = ", a + b)
  output ("Product = ", a * b)
  output ("A > B?", a > b)
  ```

  Example 2: array input, print, sort, and reverse
  ```
  ask ("Enter array size %number", size)
  user input number size
  input array z = [size]
  user input array z = [size]
  output ("Array before sorting:", z)
  sort array z
  output ("Sorted ascending:", z)
  sort array z descending
  output ("Sorted descending:", z)
  reverse array z
  output ("Reversed array:", z)
  ```

  Example 3: index assignment, push, pop, and length
  ```
  input array a = [3]
  user input array a = [3]
  output ("First item:", a[0])
  set a[0] = 99
  output ("Changed first item:", a)
  push a, 42
  output ("After push:", a)
  pop a
  output ("After pop:", a)
  output ("Array length:", length(a))
  ```

  Notes & current limitations:
  - `output(a[index])` and `set a[index] = expr` are supported. Index expressions can be numeric expressions (e.g. `set a[length(a)-1] = 0`).
  - Array element access inside complex arithmetic expressions (for example `set x = a[0] + 2`) is currently limited: `a[index]` is supported for `output(...)` and index assignment, but using `a[index]` inside arbitrary parsed arithmetic expressions may not be fully supported yet.
  - `push`, `pop`, `reverse`, and `length()` are implemented as described above.
