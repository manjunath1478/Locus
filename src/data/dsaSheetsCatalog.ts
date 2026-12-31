export type DsaDifficulty = 'Easy' | 'Medium' | 'Hard';

export interface DsaModule {
  id: string;
  stepNumber: number;
  title: string;
  targetCount: number;
  description: string;
}

export interface DsaProblem {
  id: string;
  title: string;
  moduleId: string;
  difficulty: DsaDifficulty;
  pattern: string;
  leetcodeSlug?: string;
  gfgUrl?: string;
  youtubeId?: string;
  youtubeUrl?: string;
  companies?: string[];
}

export interface DsaSheetPreset {
  id: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  badge: string;
  sourceUrl?: string;
  isCustom?: boolean;
  modules: DsaModule[];
  problemIds: string[];
}

export const STRIVER_A2Z_MODULES: DsaModule[] = [
  { id: 'm01-beginner', stepNumber: 1, title: 'Beginner Problems', targetCount: 83, description: 'Language basics, patterns, STL/collections, and basic recursion/hashing.' },
  { id: 'm02-sorting', stepNumber: 2, title: 'Sorting', targetCount: 7, description: 'Selection, Bubble, Insertion, Merge, and Quick Sort foundations.' },
  { id: 'm03-arrays', stepNumber: 3, title: 'Arrays', targetCount: 32, description: 'Two pointers, prefix sum, Kadane, matrix traversal, and subarray invariants.' },
  { id: 'm04-hashing', stepNumber: 4, title: 'Hashing', targetCount: 6, description: 'Frequency maps, prefix-hash subarrays, and O(1) lookup patterns.' },
  { id: 'm05-binary-search', stepNumber: 5, title: 'Binary Search', targetCount: 32, description: '1D bounds, rotated arrays, binary search on answers, and 2D matrix search.' },
  { id: 'm06-strings-basic', stepNumber: 6, title: 'Strings (Basic & Medium)', targetCount: 7, description: 'Anagrams, palindromes, frequency sorting, and string parsing.' },
  { id: 'm07-recursion', stepNumber: 7, title: 'Recursion & Backtracking', targetCount: 22, description: 'Subsequences, combination sum, permutations, N-Queens, and Sudoku.' },
  { id: 'm08-linked-list', stepNumber: 8, title: 'Linked-List', targetCount: 49, description: 'Fast & slow pointers, reversal, cycle detection, and LRU-style pointer rewiring.' },
  { id: 'm09-bit-manipulation', stepNumber: 9, title: 'Bit Manipulation', targetCount: 14, description: 'XOR cancellation, bitmasks, power sets, and single-number tricks.' },
  { id: 'm10-greedy', stepNumber: 10, title: 'Greedy Algorithms', targetCount: 14, description: 'Interval scheduling, jump game, fractional knapsack, and exchange arguments.' },
  { id: 'm11-sliding-window', stepNumber: 11, title: 'Sliding Window / 2 Pointer', targetCount: 13, description: 'Variable & fixed windows, at-most-K decomposition, and substring windows.' },
  { id: 'm12-stack-queues', stepNumber: 12, title: 'Stack / Queues', targetCount: 31, description: 'Monotonic stacks, next greater element, histogram area, and LRU/LFU caches.' },
  { id: 'm13-binary-trees', stepNumber: 13, title: 'Binary Trees', targetCount: 32, description: 'Traversals, diameter, LCA, views, serialization, and Morris traversal.' },
  { id: 'm14-bst', stepNumber: 14, title: 'Binary Search Trees', targetCount: 15, description: 'BST validation, kth smallest, LCA in BST, and BST iterator.' },
  { id: 'm15-heaps', stepNumber: 15, title: 'Heaps & Priority Queue', targetCount: 20, description: 'Top-K elements, K-way merge, running median, and task scheduling.' },
  { id: 'm16-graphs', stepNumber: 16, title: 'Graphs', targetCount: 46, description: 'BFS/DFS, topological sort, Dijkstra, Bellman-Ford, MST, and Disjoint Set Union.' },
  { id: 'm17-dp', stepNumber: 17, title: 'Dynamic Programming', targetCount: 53, description: '1D/2D DP, subsequences, strings, stocks, LIS, and MCM partition DP.' },
  { id: 'm18-tries', stepNumber: 18, title: 'Tries', targetCount: 7, description: 'Prefix trees, word search, and binary Trie maximum XOR.' },
  { id: 'm19-strings-adv', stepNumber: 19, title: 'Strings (Advanced Algo)', targetCount: 9, description: 'KMP, Z-function, Rabin-Karp rolling hash, and shortest palindrome.' },
  { id: 'm20-maths', stepNumber: 20, title: 'Maths', targetCount: 3, description: 'Sieve of Eratosthenes, prime factorization, and modular exponentiation.' },
];

export const CANONICAL_DSA_PROBLEMS: DsaProblem[] = [
  // Module 1: Beginner Problems
  {
    id: 'palindrome-number',
    title: 'Palindrome Number',
    moduleId: 'm01-beginner',
    difficulty: 'Easy',
    pattern: 'Basic Maths',
    leetcodeSlug: 'palindrome-number',
    youtubeId: '1xNbjMdbjug',
    companies: ['Google', 'Amazon'],
  },
  {
    id: 'reverse-integer',
    title: 'Reverse Integer',
    moduleId: 'm01-beginner',
    difficulty: 'Medium',
    pattern: 'Basic Maths',
    leetcodeSlug: 'reverse-integer',
    youtubeId: '1xNbjMdbjug',
    companies: ['Amazon', 'Apple'],
  },
  {
    id: 'valid-palindrome',
    title: 'Valid Palindrome',
    moduleId: 'm01-beginner',
    difficulty: 'Easy',
    pattern: 'Two Pointers',
    leetcodeSlug: 'valid-palindrome',
    youtubeId: 'twuC1F6gLI8',
    companies: ['Meta', 'Microsoft'],
  },
  {
    id: 'fibonacci-number',
    title: 'Fibonacci Number',
    moduleId: 'm01-beginner',
    difficulty: 'Easy',
    pattern: 'Recursion Basics',
    leetcodeSlug: 'fibonacci-number',
    youtubeId: 'kvRjNm4rVBE',
    companies: ['Amazon'],
  },
  {
    id: 'frequency-of-most-frequent',
    title: 'Frequency of the Most Frequent Element',
    moduleId: 'm01-beginner',
    difficulty: 'Medium',
    pattern: 'Sliding Window',
    leetcodeSlug: 'frequency-of-the-most-frequent-element',
    companies: ['Meta', 'Google'],
  },

  // Module 2: Sorting
  {
    id: 'sort-an-array',
    title: 'Merge Sort (Sort an Array)',
    moduleId: 'm02-sorting',
    difficulty: 'Medium',
    pattern: 'Divide & Conquer',
    leetcodeSlug: 'sort-an-array',
    youtubeId: 'ogjf7ORKfd8',
    gfgUrl: 'https://www.geeksforgeeks.org/problems/merge-sort/1',
    companies: ['Microsoft', 'Amazon'],
  },
  {
    id: 'quick-sort-gfg',
    title: 'Quick Sort',
    moduleId: 'm02-sorting',
    difficulty: 'Medium',
    pattern: 'Divide & Conquer',
    youtubeId: 'WIrA4YexLRQ',
    gfgUrl: 'https://www.geeksforgeeks.org/problems/quick-sort/1',
    companies: ['Adobe', 'Amazon'],
  },
  {
    id: 'sort-colors',
    title: 'Sort Colors (Dutch National Flag)',
    moduleId: 'm02-sorting',
    difficulty: 'Medium',
    pattern: 'Three Pointers',
    leetcodeSlug: 'sort-colors',
    youtubeId: 'tp8JIuCXBaU',
    companies: ['Microsoft', 'Amazon', 'Meta'],
  },

  // Module 3: Arrays
  {
    id: 'two-sum',
    title: 'Two Sum',
    moduleId: 'm03-arrays',
    difficulty: 'Easy',
    pattern: 'Hashing',
    leetcodeSlug: 'two-sum',
    youtubeId: 'UXDSeD9mN-k',
    companies: ['Google', 'Amazon', 'Meta', 'Microsoft'],
  },
  {
    id: 'best-time-to-buy-and-sell-stock',
    title: 'Best Time to Buy and Sell Stock',
    moduleId: 'm03-arrays',
    difficulty: 'Easy',
    pattern: 'Greedy / Prefix Min',
    leetcodeSlug: 'best-time-to-buy-and-sell-stock',
    youtubeId: 'excAOvwF_Wk',
    companies: ['Amazon', 'Meta', 'Google'],
  },
  {
    id: 'maximum-subarray',
    title: "Maximum Subarray (Kadane's Algorithm)",
    moduleId: 'm03-arrays',
    difficulty: 'Medium',
    pattern: 'Kadane / DP',
    leetcodeSlug: 'maximum-subarray',
    youtubeId: 'AHZpyENo7k4',
    companies: ['Google', 'Microsoft', 'Amazon'],
  },
  {
    id: 'next-permutation',
    title: 'Next Permutation',
    moduleId: 'm03-arrays',
    difficulty: 'Medium',
    pattern: 'Array Invariant',
    leetcodeSlug: 'next-permutation',
    youtubeId: 'JDOXKqF60RQ',
    companies: ['Google', 'Meta', 'Amazon'],
  },
  {
    id: 'set-matrix-zeroes',
    title: 'Set Matrix Zeroes',
    moduleId: 'm03-arrays',
    difficulty: 'Medium',
    pattern: 'Matrix In-Place',
    leetcodeSlug: 'set-matrix-zeroes',
    youtubeId: 'N0MgLvceX7M',
    companies: ['Microsoft', 'Amazon'],
  },
  {
    id: 'rotate-image',
    title: 'Rotate Image (90 Degrees)',
    moduleId: 'm03-arrays',
    difficulty: 'Medium',
    pattern: 'Matrix In-Place',
    leetcodeSlug: 'rotate-image',
    youtubeId: 'Z0R2u6gd3GU',
    companies: ['Amazon', 'Apple', 'Microsoft'],
  },
  {
    id: 'spiral-matrix',
    title: 'Spiral Matrix',
    moduleId: 'm03-arrays',
    difficulty: 'Medium',
    pattern: 'Matrix Traversal',
    leetcodeSlug: 'spiral-matrix',
    youtubeId: '3Zv-s9UUrFM',
    companies: ['Google', 'Microsoft', 'Meta'],
  },
  {
    id: 'three-sum',
    title: '3Sum',
    moduleId: 'm03-arrays',
    difficulty: 'Medium',
    pattern: 'Two Pointers',
    leetcodeSlug: '3sum',
    youtubeId: 'DhFh8Kw7ymk',
    companies: ['Meta', 'Amazon', 'Google'],
  },
  {
    id: 'merge-intervals',
    title: 'Merge Intervals',
    moduleId: 'm03-arrays',
    difficulty: 'Medium',
    pattern: 'Intervals',
    leetcodeSlug: 'merge-intervals',
    youtubeId: 'IexN60k62jo',
    companies: ['Google', 'Meta', 'Uber'],
  },
  {
    id: 'maximum-product-subarray',
    title: 'Maximum Product Subarray',
    moduleId: 'm03-arrays',
    difficulty: 'Medium',
    pattern: 'Prefix / Suffix',
    leetcodeSlug: 'maximum-product-subarray',
    youtubeId: 'hnswaLJvr6g',
    companies: ['Amazon', 'Microsoft', 'LinkedIn'],
  },
  {
    id: 'product-of-array-except-self',
    title: 'Product of Array Except Self',
    moduleId: 'm03-arrays',
    difficulty: 'Medium',
    pattern: 'Prefix / Suffix',
    leetcodeSlug: 'product-of-array-except-self',
    companies: ['Meta', 'Amazon', 'Apple'],
  },
  {
    id: 'container-with-most-water',
    title: 'Container With Most Water',
    moduleId: 'm03-arrays',
    difficulty: 'Medium',
    pattern: 'Two Pointers',
    leetcodeSlug: 'container-with-most-water',
    companies: ['Amazon', 'Google', 'Meta'],
  },
  {
    id: 'reverse-pairs',
    title: 'Reverse Pairs',
    moduleId: 'm03-arrays',
    difficulty: 'Hard',
    pattern: 'Merge Sort Inversion',
    leetcodeSlug: 'reverse-pairs',
    youtubeId: '0e4bZaP3MDI',
    companies: ['Google', 'Amazon'],
  },

  // Module 4: Hashing
  {
    id: 'contains-duplicate',
    title: 'Contains Duplicate',
    moduleId: 'm04-hashing',
    difficulty: 'Easy',
    pattern: 'Hashing',
    leetcodeSlug: 'contains-duplicate',
    companies: ['Amazon', 'Apple'],
  },
  {
    id: 'longest-consecutive-sequence',
    title: 'Longest Consecutive Sequence',
    moduleId: 'm04-hashing',
    difficulty: 'Medium',
    pattern: 'HashSet Sequence',
    leetcodeSlug: 'longest-consecutive-sequence',
    youtubeId: 'oO5uLE7EUlM',
    companies: ['Google', 'Amazon', 'Meta'],
  },
  {
    id: 'subarray-sum-equals-k',
    title: 'Subarray Sum Equals K',
    moduleId: 'm04-hashing',
    difficulty: 'Medium',
    pattern: 'Prefix Sum + Hash',
    leetcodeSlug: 'subarray-sum-equals-k',
    youtubeId: 'xvNwoz-ufXA',
    companies: ['Meta', 'Google', 'Amazon'],
  },
  {
    id: 'group-anagrams',
    title: 'Group Anagrams',
    moduleId: 'm04-hashing',
    difficulty: 'Medium',
    pattern: 'Hashing',
    leetcodeSlug: 'group-anagrams',
    companies: ['Amazon', 'Meta', 'Microsoft'],
  },

  // Module 5: Binary Search
  {
    id: 'binary-search',
    title: 'Binary Search',
    moduleId: 'm05-binary-search',
    difficulty: 'Easy',
    pattern: 'Binary Search 1D',
    leetcodeSlug: 'binary-search',
    youtubeId: 'MHf6awe89xw',
    companies: ['Google', 'Amazon'],
  },
  {
    id: 'search-in-rotated-sorted-array',
    title: 'Search in Rotated Sorted Array',
    moduleId: 'm05-binary-search',
    difficulty: 'Medium',
    pattern: 'Rotated Binary Search',
    leetcodeSlug: 'search-in-rotated-sorted-array',
    youtubeId: '5qGrJbHhqFs',
    companies: ['Meta', 'Amazon', 'Microsoft'],
  },
  {
    id: 'find-minimum-in-rotated-sorted-array',
    title: 'Find Minimum in Rotated Sorted Array',
    moduleId: 'm05-binary-search',
    difficulty: 'Medium',
    pattern: 'Rotated Binary Search',
    leetcodeSlug: 'find-minimum-in-rotated-sorted-array',
    youtubeId: 'nhEMDKMB44g',
    companies: ['Amazon', 'Microsoft', 'Uber'],
  },
  {
    id: 'find-peak-element',
    title: 'Find Peak Element',
    moduleId: 'm05-binary-search',
    difficulty: 'Medium',
    pattern: 'Binary Search 1D',
    leetcodeSlug: 'find-peak-element',
    youtubeId: 'cXxmbemS6XM',
    companies: ['Meta', 'Google'],
  },
  {
    id: 'koko-eating-bananas',
    title: 'Koko Eating Bananas',
    moduleId: 'm05-binary-search',
    difficulty: 'Medium',
    pattern: 'BS on Answers',
    leetcodeSlug: 'koko-eating-bananas',
    youtubeId: 'qyfekrNni90',
    companies: ['Google', 'Amazon', 'Airbnb'],
  },
  {
    id: 'capacity-to-ship-packages-within-d-days',
    title: 'Capacity To Ship Packages Within D Days',
    moduleId: 'm05-binary-search',
    difficulty: 'Medium',
    pattern: 'BS on Answers',
    leetcodeSlug: 'capacity-to-ship-packages-within-d-days',
    youtubeId: 'MG-Ac4TAvTY',
    companies: ['Amazon', 'Meta', 'Uber'],
  },
  {
    id: 'split-array-largest-sum',
    title: 'Split Array Largest Sum (Book Allocation)',
    moduleId: 'm05-binary-search',
    difficulty: 'Hard',
    pattern: 'BS on Answers',
    leetcodeSlug: 'split-array-largest-sum',
    youtubeId: 'thUd_WJn6wk',
    companies: ['Google', 'Amazon', 'Meta'],
  },
  {
    id: 'median-of-two-sorted-arrays',
    title: 'Median of Two Sorted Arrays',
    moduleId: 'm05-binary-search',
    difficulty: 'Hard',
    pattern: 'BS Partition',
    leetcodeSlug: 'median-of-two-sorted-arrays',
    youtubeId: 'C2rRzz-JDk8',
    companies: ['Google', 'Amazon', 'Microsoft'],
  },
  {
    id: 'search-a-2d-matrix',
    title: 'Search a 2D Matrix',
    moduleId: 'm05-binary-search',
    difficulty: 'Medium',
    pattern: '2D Binary Search',
    leetcodeSlug: 'search-a-2d-matrix',
    youtubeId: 'JXU4Akft7yk',
    companies: ['Amazon', 'Microsoft'],
  },

  // Module 6: Strings (Basic & Medium)
  {
    id: 'valid-anagram',
    title: 'Valid Anagram',
    moduleId: 'm06-strings-basic',
    difficulty: 'Easy',
    pattern: 'Frequency Count',
    leetcodeSlug: 'valid-anagram',
    companies: ['Amazon', 'Google'],
  },
  {
    id: 'longest-palindromic-substring',
    title: 'Longest Palindromic Substring',
    moduleId: 'm06-strings-basic',
    difficulty: 'Medium',
    pattern: 'Expand Around Center',
    leetcodeSlug: 'longest-palindromic-substring',
    companies: ['Amazon', 'Microsoft', 'Google'],
  },
  {
    id: 'palindromic-substrings',
    title: 'Palindromic Substrings',
    moduleId: 'm06-strings-basic',
    difficulty: 'Medium',
    pattern: 'Expand Around Center',
    leetcodeSlug: 'palindromic-substrings',
    companies: ['Meta', 'Google'],
  },
  {
    id: 'reverse-words-in-a-string',
    title: 'Reverse Words in a String',
    moduleId: 'm06-strings-basic',
    difficulty: 'Medium',
    pattern: 'Two Pointers',
    leetcodeSlug: 'reverse-words-in-a-string',
    companies: ['Microsoft', 'Amazon'],
  },

  // Module 7: Recursion & Backtracking
  {
    id: 'subsets',
    title: 'Subsets (Power Set)',
    moduleId: 'm07-recursion',
    difficulty: 'Medium',
    pattern: 'Backtracking',
    leetcodeSlug: 'subsets',
    youtubeId: 'AxNNVECce8c',
    companies: ['Meta', 'Amazon', 'Google'],
  },
  {
    id: 'combination-sum',
    title: 'Combination Sum',
    moduleId: 'm07-recursion',
    difficulty: 'Medium',
    pattern: 'Backtracking',
    leetcodeSlug: 'combination-sum',
    youtubeId: 'OyZFFqQtu98',
    companies: ['Amazon', 'Airbnb', 'Meta'],
  },
  {
    id: 'palindrome-partitioning',
    title: 'Palindrome Partitioning',
    moduleId: 'm07-recursion',
    difficulty: 'Medium',
    pattern: 'Backtracking',
    leetcodeSlug: 'palindrome-partitioning',
    youtubeId: 'WBgsABoClE0',
    companies: ['Google', 'Amazon'],
  },
  {
    id: 'word-search',
    title: 'Word Search',
    moduleId: 'm07-recursion',
    difficulty: 'Medium',
    pattern: 'Grid Backtracking',
    leetcodeSlug: 'word-search',
    companies: ['Amazon', 'Microsoft', 'Meta'],
  },
  {
    id: 'n-queens',
    title: 'N-Queens',
    moduleId: 'm07-recursion',
    difficulty: 'Hard',
    pattern: 'Backtracking',
    leetcodeSlug: 'n-queens',
    youtubeId: 'i05Ju7AftcM',
    companies: ['Google', 'Amazon'],
  },
  {
    id: 'sudoku-solver',
    title: 'Sudoku Solver',
    moduleId: 'm07-recursion',
    difficulty: 'Hard',
    pattern: 'Backtracking',
    leetcodeSlug: 'sudoku-solver',
    youtubeId: 'FWAIf_EVUKE',
    companies: ['Google', 'Uber'],
  },

  // Module 8: Linked-List
  {
    id: 'reverse-linked-list',
    title: 'Reverse Linked List',
    moduleId: 'm08-linked-list',
    difficulty: 'Easy',
    pattern: 'Pointer Rewiring',
    leetcodeSlug: 'reverse-linked-list',
    youtubeId: 'D2vI2DNJGd8',
    companies: ['Amazon', 'Microsoft', 'Google'],
  },
  {
    id: 'linked-list-cycle',
    title: 'Linked List Cycle',
    moduleId: 'm08-linked-list',
    difficulty: 'Easy',
    pattern: 'Fast & Slow Pointers',
    leetcodeSlug: 'linked-list-cycle',
    youtubeId: 'wiOo4DC5GGA',
    companies: ['Amazon', 'Microsoft'],
  },
  {
    id: 'merge-two-sorted-lists',
    title: 'Merge Two Sorted Lists',
    moduleId: 'm08-linked-list',
    difficulty: 'Easy',
    pattern: 'Two Pointers',
    leetcodeSlug: 'merge-two-sorted-lists',
    youtubeId: 'jXu-H7XuClE',
    companies: ['Amazon', 'Meta', 'Microsoft'],
  },
  {
    id: 'remove-nth-node-from-end',
    title: 'Remove Nth Node From End of List',
    moduleId: 'm08-linked-list',
    difficulty: 'Medium',
    pattern: 'Fast & Slow Pointers',
    leetcodeSlug: 'remove-nth-node-from-end-of-list',
    youtubeId: '3kMKYQ2wNIU',
    companies: ['Meta', 'Amazon'],
  },
  {
    id: 'reorder-list',
    title: 'Reorder List',
    moduleId: 'm08-linked-list',
    difficulty: 'Medium',
    pattern: 'Fast & Slow Pointers',
    leetcodeSlug: 'reorder-list',
    companies: ['Meta', 'Amazon'],
  },
  {
    id: 'reverse-nodes-in-k-group',
    title: 'Reverse Nodes in k-Group',
    moduleId: 'm08-linked-list',
    difficulty: 'Hard',
    pattern: 'Pointer Rewiring',
    leetcodeSlug: 'reverse-nodes-in-k-group',
    youtubeId: 'lIar1skcQYI',
    companies: ['Amazon', 'Microsoft', 'Google'],
  },
  {
    id: 'merge-k-sorted-lists',
    title: 'Merge k Sorted Lists',
    moduleId: 'm08-linked-list',
    difficulty: 'Hard',
    pattern: 'Heap / Divide & Conquer',
    leetcodeSlug: 'merge-k-sorted-lists',
    youtubeId: '1zktEpULLJg',
    companies: ['Meta', 'Google', 'Amazon'],
  },

  // Module 9: Bit Manipulation
  {
    id: 'single-number',
    title: 'Single Number',
    moduleId: 'm09-bit-manipulation',
    difficulty: 'Easy',
    pattern: 'XOR Cancellation',
    leetcodeSlug: 'single-number',
    youtubeId: 'bYWLJb3vCWY',
    companies: ['Amazon', 'Google'],
  },
  {
    id: 'number-of-1-bits',
    title: 'Number of 1 Bits',
    moduleId: 'm09-bit-manipulation',
    difficulty: 'Easy',
    pattern: 'Bitmask',
    leetcodeSlug: 'number-of-1-bits',
    companies: ['Apple', 'Microsoft'],
  },
  {
    id: 'counting-bits',
    title: 'Counting Bits',
    moduleId: 'm09-bit-manipulation',
    difficulty: 'Easy',
    pattern: 'Bit DP',
    leetcodeSlug: 'counting-bits',
    companies: ['Google', 'Amazon'],
  },
  {
    id: 'missing-number',
    title: 'Missing Number',
    moduleId: 'm09-bit-manipulation',
    difficulty: 'Easy',
    pattern: 'XOR Cancellation',
    leetcodeSlug: 'missing-number',
    companies: ['Amazon', 'Microsoft'],
  },
  {
    id: 'reverse-bits',
    title: 'Reverse Bits',
    moduleId: 'm09-bit-manipulation',
    difficulty: 'Easy',
    pattern: 'Bitmask',
    leetcodeSlug: 'reverse-bits',
    companies: ['Apple', 'Qualcomm'],
  },

  // Module 10: Greedy Algorithms
  {
    id: 'jump-game',
    title: 'Jump Game',
    moduleId: 'm10-greedy',
    difficulty: 'Medium',
    pattern: 'Greedy Reach',
    leetcodeSlug: 'jump-game',
    youtubeId: 'tZAa_jJ3SwQ',
    companies: ['Amazon', 'Microsoft'],
  },
  {
    id: 'jump-game-ii',
    title: 'Jump Game II',
    moduleId: 'm10-greedy',
    difficulty: 'Medium',
    pattern: 'Greedy BFS Layer',
    leetcodeSlug: 'jump-game-ii',
    youtubeId: '7SBVnw7GSTk',
    companies: ['Amazon', 'Google'],
  },
  {
    id: 'insert-interval',
    title: 'Insert Interval',
    moduleId: 'm10-greedy',
    difficulty: 'Medium',
    pattern: 'Intervals',
    leetcodeSlug: 'insert-interval',
    youtubeId: 'xxRE-46OCC8',
    companies: ['Google', 'LinkedIn'],
  },
  {
    id: 'non-overlapping-intervals',
    title: 'Non-overlapping Intervals',
    moduleId: 'm10-greedy',
    difficulty: 'Medium',
    pattern: 'Intervals',
    leetcodeSlug: 'non-overlapping-intervals',
    youtubeId: 'HDHQ8lAWakY',
    companies: ['Meta', 'Amazon'],
  },
  {
    id: 'n-meetings-in-one-room',
    title: 'N Meetings in One Room',
    moduleId: 'm10-greedy',
    difficulty: 'Easy',
    pattern: 'Intervals',
    youtubeId: 'mKfhTotEguk',
    gfgUrl: 'https://www.geeksforgeeks.org/problems/n-meetings-in-one-room-1587115620/1',
    companies: ['Amazon', 'Flipkart'],
  },

  // Module 11: Sliding Window / 2 Pointer
  {
    id: 'longest-substring-without-repeating-characters',
    title: 'Longest Substring Without Repeating Characters',
    moduleId: 'm11-sliding-window',
    difficulty: 'Medium',
    pattern: 'Sliding Window',
    leetcodeSlug: 'longest-substring-without-repeating-characters',
    youtubeId: '-zSxTJkcdAo',
    companies: ['Amazon', 'Google', 'Meta'],
  },
  {
    id: 'longest-repeating-character-replacement',
    title: 'Longest Repeating Character Replacement',
    moduleId: 'm11-sliding-window',
    difficulty: 'Medium',
    pattern: 'Sliding Window',
    leetcodeSlug: 'longest-repeating-character-replacement',
    youtubeId: '_eNhaDCr6P0',
    companies: ['Google', 'Amazon'],
  },
  {
    id: 'max-consecutive-ones-iii',
    title: 'Max Consecutive Ones III',
    moduleId: 'm11-sliding-window',
    difficulty: 'Medium',
    pattern: 'Sliding Window',
    leetcodeSlug: 'max-consecutive-ones-iii',
    youtubeId: '3E4JBHSLpYk',
    companies: ['Meta', 'Google'],
  },
  {
    id: 'minimum-window-substring',
    title: 'Minimum Window Substring',
    moduleId: 'm11-sliding-window',
    difficulty: 'Hard',
    pattern: 'Sliding Window',
    leetcodeSlug: 'minimum-window-substring',
    youtubeId: 'WJaij9ffOIY',
    companies: ['Meta', 'Google', 'Uber'],
  },

  // Module 12: Stack / Queues
  {
    id: 'valid-parentheses',
    title: 'Valid Parentheses',
    moduleId: 'm12-stack-queues',
    difficulty: 'Easy',
    pattern: 'Stack',
    leetcodeSlug: 'valid-parentheses',
    youtubeId: 'xwjS0iZhw4I',
    companies: ['Amazon', 'Meta', 'Google'],
  },
  {
    id: 'min-stack',
    title: 'Min Stack',
    moduleId: 'm12-stack-queues',
    difficulty: 'Medium',
    pattern: 'Stack Design',
    leetcodeSlug: 'min-stack',
    youtubeId: 'NdDIaH91P0g',
    companies: ['Amazon', 'Bloomberg'],
  },
  {
    id: 'next-greater-element-ii',
    title: 'Next Greater Element II',
    moduleId: 'm12-stack-queues',
    difficulty: 'Medium',
    pattern: 'Monotonic Stack',
    leetcodeSlug: 'next-greater-element-ii',
    youtubeId: '7PrncD7v9YQ',
    companies: ['Google', 'Amazon'],
  },
  {
    id: 'trapping-rain-water',
    title: 'Trapping Rain Water',
    moduleId: 'm12-stack-queues',
    difficulty: 'Hard',
    pattern: 'Two Pointers / Monotonic Stack',
    leetcodeSlug: 'trapping-rain-water',
    youtubeId: '1_5VuquLbXg',
    companies: ['Google', 'Amazon', 'Meta', 'Goldman Sachs'],
  },
  {
    id: 'largest-rectangle-in-histogram',
    title: 'Largest Rectangle in Histogram',
    moduleId: 'm12-stack-queues',
    difficulty: 'Hard',
    pattern: 'Monotonic Stack',
    leetcodeSlug: 'largest-rectangle-in-histogram',
    youtubeId: 'Bzat9vgD0fs',
    companies: ['Google', 'Amazon', 'Microsoft'],
  },
  {
    id: 'sliding-window-maximum',
    title: 'Sliding Window Maximum',
    moduleId: 'm12-stack-queues',
    difficulty: 'Hard',
    pattern: 'Monotonic Deque',
    leetcodeSlug: 'sliding-window-maximum',
    youtubeId: 'NwBvene4Imo',
    companies: ['Amazon', 'Google', 'Uber'],
  },
  {
    id: 'lru-cache',
    title: 'LRU Cache',
    moduleId: 'm12-stack-queues',
    difficulty: 'Medium',
    pattern: 'DLL + HashMap Design',
    leetcodeSlug: 'lru-cache',
    youtubeId: 'z9bJUPxzFOw',
    companies: ['Amazon', 'Meta', 'Google', 'Microsoft'],
  },

  // Module 13: Binary Trees
  {
    id: 'maximum-depth-of-binary-tree',
    title: 'Maximum Depth of Binary Tree',
    moduleId: 'm13-binary-trees',
    difficulty: 'Easy',
    pattern: 'Tree DFS',
    leetcodeSlug: 'maximum-depth-of-binary-tree',
    youtubeId: 'eD3tmO66aBA',
    companies: ['Amazon', 'LinkedIn'],
  },
  {
    id: 'invert-binary-tree',
    title: 'Invert Binary Tree',
    moduleId: 'm13-binary-trees',
    difficulty: 'Easy',
    pattern: 'Tree DFS',
    leetcodeSlug: 'invert-binary-tree',
    companies: ['Google', 'Amazon'],
  },
  {
    id: 'same-tree',
    title: 'Same Tree',
    moduleId: 'm13-binary-trees',
    difficulty: 'Easy',
    pattern: 'Tree DFS',
    leetcodeSlug: 'same-tree',
    youtubeId: 'BhuvF_-PWS0',
    companies: ['Amazon', 'Microsoft'],
  },
  {
    id: 'binary-tree-level-order-traversal',
    title: 'Binary Tree Level Order Traversal',
    moduleId: 'm13-binary-trees',
    difficulty: 'Medium',
    pattern: 'Tree BFS',
    leetcodeSlug: 'binary-tree-level-order-traversal',
    youtubeId: 'EoAsWbO7sqg',
    companies: ['Meta', 'Amazon', 'Microsoft'],
  },
  {
    id: 'diameter-of-binary-tree',
    title: 'Diameter of Binary Tree',
    moduleId: 'm13-binary-trees',
    difficulty: 'Easy',
    pattern: 'Tree Height DP',
    leetcodeSlug: 'diameter-of-binary-tree',
    youtubeId: 'Rezetez59Nk',
    companies: ['Meta', 'Google', 'Amazon'],
  },
  {
    id: 'lowest-common-ancestor-of-a-binary-tree',
    title: 'Lowest Common Ancestor of a Binary Tree',
    moduleId: 'm13-binary-trees',
    difficulty: 'Medium',
    pattern: 'Tree DFS',
    leetcodeSlug: 'lowest-common-ancestor-of-a-binary-tree',
    youtubeId: '_-QHfMDde90',
    companies: ['Meta', 'Amazon', 'Google'],
  },
  {
    id: 'construct-bt-preorder-inorder',
    title: 'Construct Binary Tree from Preorder and Inorder',
    moduleId: 'm13-binary-trees',
    difficulty: 'Medium',
    pattern: 'Tree Divide & Conquer',
    leetcodeSlug: 'construct-binary-tree-from-preorder-and-inorder-traversal',
    youtubeId: 'aZNaLrVebKQ',
    companies: ['Microsoft', 'Amazon'],
  },
  {
    id: 'binary-tree-maximum-path-sum',
    title: 'Binary Tree Maximum Path Sum',
    moduleId: 'm13-binary-trees',
    difficulty: 'Hard',
    pattern: 'Tree Height DP',
    leetcodeSlug: 'binary-tree-maximum-path-sum',
    youtubeId: 'WszrfSwMz58',
    companies: ['Meta', 'Google', 'Amazon'],
  },
  {
    id: 'serialize-and-deserialize-binary-tree',
    title: 'Serialize and Deserialize Binary Tree',
    moduleId: 'm13-binary-trees',
    difficulty: 'Hard',
    pattern: 'Tree BFS / Design',
    leetcodeSlug: 'serialize-and-deserialize-binary-tree',
    youtubeId: '-YbXySKJsX8',
    companies: ['Meta', 'Google', 'Uber'],
  },

  // Module 14: Binary Search Trees
  {
    id: 'validate-binary-search-tree',
    title: 'Validate Binary Search Tree',
    moduleId: 'm14-bst',
    difficulty: 'Medium',
    pattern: 'BST Range Invariant',
    leetcodeSlug: 'validate-binary-search-tree',
    youtubeId: 'f-sj7I5oXEI',
    companies: ['Amazon', 'Meta', 'Microsoft'],
  },
  {
    id: 'kth-smallest-element-in-a-bst',
    title: 'Kth Smallest Element in a BST',
    moduleId: 'm14-bst',
    difficulty: 'Medium',
    pattern: 'BST Inorder',
    leetcodeSlug: 'kth-smallest-element-in-a-bst',
    youtubeId: '9TJYWh0adfk',
    companies: ['Amazon', 'Uber', 'Google'],
  },
  {
    id: 'lowest-common-ancestor-of-a-bst',
    title: 'Lowest Common Ancestor of a BST',
    moduleId: 'm14-bst',
    difficulty: 'Medium',
    pattern: 'BST Split',
    leetcodeSlug: 'lowest-common-ancestor-of-a-binary-search-tree',
    youtubeId: 'cX_kPV_foZc',
    companies: ['Meta', 'Amazon'],
  },

  // Module 15: Heaps
  {
    id: 'kth-largest-element-in-an-array',
    title: 'Kth Largest Element in an Array',
    moduleId: 'm15-heaps',
    difficulty: 'Medium',
    pattern: 'Top-K Heap',
    leetcodeSlug: 'kth-largest-element-in-an-array',
    companies: ['Meta', 'Amazon', 'Google'],
  },
  {
    id: 'top-k-frequent-elements',
    title: 'Top K Frequent Elements',
    moduleId: 'm15-heaps',
    difficulty: 'Medium',
    pattern: 'Top-K Heap / Bucket',
    leetcodeSlug: 'top-k-frequent-elements',
    companies: ['Meta', 'Amazon', 'Google'],
  },
  {
    id: 'find-median-from-data-stream',
    title: 'Find Median from Data Stream',
    moduleId: 'm15-heaps',
    difficulty: 'Hard',
    pattern: 'Two Heaps',
    leetcodeSlug: 'find-median-from-data-stream',
    companies: ['Amazon', 'Google', 'Microsoft'],
  },

  // Module 16: Graphs
  {
    id: 'number-of-islands',
    title: 'Number of Islands',
    moduleId: 'm16-graphs',
    difficulty: 'Medium',
    pattern: 'Grid BFS / DFS',
    leetcodeSlug: 'number-of-islands',
    youtubeId: 'muncqlKJrH0',
    companies: ['Amazon', 'Meta', 'Google'],
  },
  {
    id: 'rotting-oranges',
    title: 'Rotting Oranges',
    moduleId: 'm16-graphs',
    difficulty: 'Medium',
    pattern: 'Multi-Source BFS',
    leetcodeSlug: 'rotting-oranges',
    youtubeId: 'yf3oUhkvqA0',
    companies: ['Amazon', 'Microsoft', 'Google'],
  },
  {
    id: 'clone-graph',
    title: 'Clone Graph',
    moduleId: 'm16-graphs',
    difficulty: 'Medium',
    pattern: 'Graph DFS / HashMap',
    leetcodeSlug: 'clone-graph',
    companies: ['Meta', 'Google', 'Amazon'],
  },
  {
    id: 'pacific-atlantic-water-flow',
    title: 'Pacific Atlantic Water Flow',
    moduleId: 'm16-graphs',
    difficulty: 'Medium',
    pattern: 'Multi-Source DFS',
    leetcodeSlug: 'pacific-atlantic-water-flow',
    companies: ['Google', 'Amazon'],
  },
  {
    id: 'course-schedule',
    title: 'Course Schedule (Cycle / Topo Sort)',
    moduleId: 'm16-graphs',
    difficulty: 'Medium',
    pattern: 'Topological Sort',
    leetcodeSlug: 'course-schedule',
    youtubeId: 'WAOfKpxYHR8',
    companies: ['Amazon', 'Meta', 'Google'],
  },
  {
    id: 'word-ladder',
    title: 'Word Ladder',
    moduleId: 'm16-graphs',
    difficulty: 'Hard',
    pattern: 'Shortest Path BFS',
    leetcodeSlug: 'word-ladder',
    youtubeId: 'tRPda0rcf8E',
    companies: ['Amazon', 'Google', 'Uber'],
  },
  {
    id: 'network-delay-time',
    title: 'Network Delay Time (Dijkstra)',
    moduleId: 'm16-graphs',
    difficulty: 'Medium',
    pattern: 'Dijkstra Shortest Path',
    leetcodeSlug: 'network-delay-time',
    youtubeId: 'V6H1qAeB-l4',
    companies: ['Google', 'Amazon'],
  },
  {
    id: 'accounts-merge',
    title: 'Accounts Merge (Disjoint Set Union)',
    moduleId: 'm16-graphs',
    difficulty: 'Medium',
    pattern: 'Disjoint Set Union',
    leetcodeSlug: 'accounts-merge',
    youtubeId: 'FMwpt_aQOGw',
    companies: ['Meta', 'Google'],
  },

  // Module 17: Dynamic Programming
  {
    id: 'climbing-stairs',
    title: 'Climbing Stairs',
    moduleId: 'm17-dp',
    difficulty: 'Easy',
    pattern: '1D DP',
    leetcodeSlug: 'climbing-stairs',
    youtubeId: 'mLfjzJsN8us',
    companies: ['Amazon', 'Google'],
  },
  {
    id: 'house-robber',
    title: 'House Robber',
    moduleId: 'm17-dp',
    difficulty: 'Medium',
    pattern: '1D DP',
    leetcodeSlug: 'house-robber',
    youtubeId: 'GrMBfJNk_NY',
    companies: ['Amazon', 'Google', 'Cisco'],
  },
  {
    id: 'house-robber-ii',
    title: 'House Robber II',
    moduleId: 'm17-dp',
    difficulty: 'Medium',
    pattern: 'Circular 1D DP',
    leetcodeSlug: 'house-robber-ii',
    youtubeId: '3WaxQMELSkw',
    companies: ['Google', 'Microsoft'],
  },
  {
    id: 'unique-paths',
    title: 'Unique Paths',
    moduleId: 'm17-dp',
    difficulty: 'Medium',
    pattern: 'DP on Grids',
    leetcodeSlug: 'unique-paths',
    youtubeId: 'sdE0A2Oxofw',
    companies: ['Google', 'Amazon', 'Meta'],
  },
  {
    id: 'coin-change',
    title: 'Coin Change',
    moduleId: 'm17-dp',
    difficulty: 'Medium',
    pattern: 'Unbounded Knapsack DP',
    leetcodeSlug: 'coin-change',
    youtubeId: 'myPeWb3Y68A',
    companies: ['Amazon', 'Google', 'Microsoft'],
  },
  {
    id: 'longest-increasing-subsequence',
    title: 'Longest Increasing Subsequence',
    moduleId: 'm17-dp',
    difficulty: 'Medium',
    pattern: 'LIS DP',
    leetcodeSlug: 'longest-increasing-subsequence',
    youtubeId: 'ekcwMsSIzVc',
    companies: ['Google', 'Amazon', 'Microsoft'],
  },
  {
    id: 'longest-common-subsequence',
    title: 'Longest Common Subsequence',
    moduleId: 'm17-dp',
    difficulty: 'Medium',
    pattern: 'DP on Strings',
    leetcodeSlug: 'longest-common-subsequence',
    youtubeId: 'NPZn9jBrX8U',
    companies: ['Amazon', 'Google'],
  },
  {
    id: 'word-break',
    title: 'Word Break',
    moduleId: 'm17-dp',
    difficulty: 'Medium',
    pattern: 'Partition DP',
    leetcodeSlug: 'word-break',
    companies: ['Meta', 'Amazon', 'Google'],
  },
  {
    id: 'decode-ways',
    title: 'Decode Ways',
    moduleId: 'm17-dp',
    difficulty: 'Medium',
    pattern: '1D DP',
    leetcodeSlug: 'decode-ways',
    companies: ['Meta', 'Amazon', 'Uber'],
  },
  {
    id: 'edit-distance',
    title: 'Edit Distance',
    moduleId: 'm17-dp',
    difficulty: 'Medium',
    pattern: 'DP on Strings',
    leetcodeSlug: 'edit-distance',
    youtubeId: 'fJaKO8FbDdo',
    companies: ['Google', 'Amazon', 'Microsoft'],
  },
  {
    id: 'burst-balloons',
    title: 'Burst Balloons',
    moduleId: 'm17-dp',
    difficulty: 'Hard',
    pattern: 'MCM Partition DP',
    leetcodeSlug: 'burst-balloons',
    youtubeId: 'Yz4LlDSlkns',
    companies: ['Google', 'Amazon'],
  },

  // Module 18: Tries
  {
    id: 'implement-trie-prefix-tree',
    title: 'Implement Trie (Prefix Tree)',
    moduleId: 'm18-tries',
    difficulty: 'Medium',
    pattern: 'Trie',
    leetcodeSlug: 'implement-trie-prefix-tree',
    youtubeId: 'dBGUmUQhjaM',
    companies: ['Google', 'Amazon', 'Microsoft'],
  },
  {
    id: 'design-add-and-search-words',
    title: 'Design Add and Search Words Data Structure',
    moduleId: 'm18-tries',
    difficulty: 'Medium',
    pattern: 'Trie + DFS',
    leetcodeSlug: 'design-add-and-search-words-data-structure',
    companies: ['Meta', 'Amazon'],
  },
  {
    id: 'word-search-ii',
    title: 'Word Search II',
    moduleId: 'm18-tries',
    difficulty: 'Hard',
    pattern: 'Trie + Grid Backtracking',
    leetcodeSlug: 'word-search-ii',
    companies: ['Amazon', 'Uber', 'Microsoft'],
  },
  {
    id: 'maximum-xor-of-two-numbers',
    title: 'Maximum XOR of Two Numbers in an Array',
    moduleId: 'm18-tries',
    difficulty: 'Medium',
    pattern: 'Binary Trie',
    leetcodeSlug: 'maximum-xor-of-two-numbers-in-an-array',
    youtubeId: 'EIhAwfHubE8',
    companies: ['Google', 'Amazon'],
  },

  // Module 19: Strings (Advanced Algo)
  {
    id: 'find-index-first-occurrence',
    title: 'Find the Index of the First Occurrence (KMP / Z)',
    moduleId: 'm19-strings-adv',
    difficulty: 'Easy',
    pattern: 'KMP / String Matching',
    leetcodeSlug: 'find-the-index-of-the-first-occurrence-in-a-string',
    companies: ['Microsoft', 'Amazon'],
  },
  {
    id: 'repeated-string-match',
    title: 'Repeated String Match (Rabin-Karp)',
    moduleId: 'm19-strings-adv',
    difficulty: 'Medium',
    pattern: 'Rolling Hash',
    leetcodeSlug: 'repeated-string-match',
    companies: ['Google'],
  },
  {
    id: 'shortest-palindrome',
    title: 'Shortest Palindrome',
    moduleId: 'm19-strings-adv',
    difficulty: 'Hard',
    pattern: 'KMP LPS',
    leetcodeSlug: 'shortest-palindrome',
    companies: ['Google', 'Amazon'],
  },

  // Module 20: Maths
  {
    id: 'count-primes',
    title: 'Count Primes (Sieve of Eratosthenes)',
    moduleId: 'm20-maths',
    difficulty: 'Medium',
    pattern: 'Number Theory',
    leetcodeSlug: 'count-primes',
    youtubeId: 'g5Fuxn_AvSk',
    companies: ['Amazon', 'Microsoft'],
  },
  {
    id: 'powx-n',
    title: 'Pow(x, n) — Binary Exponentiation',
    moduleId: 'm20-maths',
    difficulty: 'Medium',
    pattern: 'Binary Exponentiation',
    leetcodeSlug: 'powx-n',
    youtubeId: 'l0YC3876qxg',
    companies: ['Meta', 'Google', 'Amazon'],
  },
];

export const CANONICAL_PROBLEM_MAP: Record<string, DsaProblem> = Object.fromEntries(
  CANONICAL_DSA_PROBLEMS.map((p) => [p.id, p]),
);

const BLIND_75_IDS = [
  'two-sum',
  'best-time-to-buy-and-sell-stock',
  'contains-duplicate',
  'product-of-array-except-self',
  'maximum-subarray',
  'maximum-product-subarray',
  'find-minimum-in-rotated-sorted-array',
  'search-in-rotated-sorted-array',
  'three-sum',
  'container-with-most-water',
  'number-of-1-bits',
  'counting-bits',
  'missing-number',
  'reverse-bits',
  'climbing-stairs',
  'coin-change',
  'longest-increasing-subsequence',
  'longest-common-subsequence',
  'word-break',
  'combination-sum',
  'house-robber',
  'house-robber-ii',
  'decode-ways',
  'unique-paths',
  'jump-game',
  'clone-graph',
  'course-schedule',
  'pacific-atlantic-water-flow',
  'number-of-islands',
  'longest-consecutive-sequence',
  'insert-interval',
  'merge-intervals',
  'non-overlapping-intervals',
  'reverse-linked-list',
  'linked-list-cycle',
  'merge-two-sorted-lists',
  'merge-k-sorted-lists',
  'remove-nth-node-from-end',
  'reorder-list',
  'set-matrix-zeroes',
  'spiral-matrix',
  'rotate-image',
  'word-search',
  'longest-substring-without-repeating-characters',
  'longest-repeating-character-replacement',
  'minimum-window-substring',
  'valid-anagram',
  'group-anagrams',
  'valid-parentheses',
  'valid-palindrome',
  'longest-palindromic-substring',
  'palindromic-substrings',
  'maximum-depth-of-binary-tree',
  'same-tree',
  'invert-binary-tree',
  'binary-tree-maximum-path-sum',
  'binary-tree-level-order-traversal',
  'serialize-and-deserialize-binary-tree',
  'construct-bt-preorder-inorder',
  'validate-binary-search-tree',
  'kth-smallest-element-in-a-bst',
  'lowest-common-ancestor-of-a-bst',
  'implement-trie-prefix-tree',
  'design-add-and-search-words',
  'word-search-ii',
  'top-k-frequent-elements',
  'find-median-from-data-stream',
];

const STRIVER_75_IDS = [
  'two-sum',
  'sort-colors',
  'maximum-subarray',
  'next-permutation',
  'best-time-to-buy-and-sell-stock',
  'set-matrix-zeroes',
  'merge-intervals',
  'subarray-sum-equals-k',
  'longest-consecutive-sequence',
  'search-in-rotated-sorted-array',
  'koko-eating-bananas',
  'capacity-to-ship-packages-within-d-days',
  'split-array-largest-sum',
  'median-of-two-sorted-arrays',
  'combination-sum',
  'n-queens',
  'reverse-linked-list',
  'linked-list-cycle',
  'reverse-nodes-in-k-group',
  'jump-game',
  'n-meetings-in-one-room',
  'longest-substring-without-repeating-characters',
  'minimum-window-substring',
  'trapping-rain-water',
  'largest-rectangle-in-histogram',
  'sliding-window-maximum',
  'lru-cache',
  'diameter-of-binary-tree',
  'lowest-common-ancestor-of-a-binary-tree',
  'binary-tree-maximum-path-sum',
  'validate-binary-search-tree',
  'kth-smallest-element-in-a-bst',
  'find-median-from-data-stream',
  'number-of-islands',
  'rotting-oranges',
  'course-schedule',
  'word-ladder',
  'network-delay-time',
  'accounts-merge',
  'house-robber',
  'coin-change',
  'longest-increasing-subsequence',
  'longest-common-subsequence',
  'edit-distance',
  'burst-balloons',
  'implement-trie-prefix-tree',
  'maximum-xor-of-two-numbers',
];

export const BUILTIN_DSA_SHEETS: DsaSheetPreset[] = [
  {
    id: 'striver-a2z',
    title: "Striver's A2Z DSA Sheet",
    shortTitle: "Striver's A2Z",
    subtitle: '20-module language-agnostic DSA roadmap with curated core problems & JSON/CSV expansion.',
    badge: '20 Modules',
    sourceUrl: 'https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet',
    modules: STRIVER_A2Z_MODULES,
    problemIds: CANONICAL_DSA_PROBLEMS.map((p) => p.id),
  },
  {
    id: 'blind-75',
    title: 'Blind 75 Interview Sprint',
    shortTitle: 'Blind 75',
    subtitle: 'High-signal interview patterns sharing progress directly with your A2Z roadmap.',
    badge: 'Interview Sprint',
    modules: STRIVER_A2Z_MODULES.filter((m) =>
      BLIND_75_IDS.some((id) => CANONICAL_PROBLEM_MAP[id]?.moduleId === m.id),
    ),
    problemIds: BLIND_75_IDS.filter((id) => Boolean(CANONICAL_PROBLEM_MAP[id])),
  },
  {
    id: 'striver-75',
    title: "Striver's 75 Last-Minute Revision",
    shortTitle: "Striver's 75",
    subtitle: 'High-frequency FAANG & placement revision problems across every core pattern.',
    badge: 'Last-Minute',
    sourceUrl: 'https://takeuforward.org/prep-hub',
    modules: STRIVER_A2Z_MODULES.filter((m) =>
      STRIVER_75_IDS.some((id) => CANONICAL_PROBLEM_MAP[id]?.moduleId === m.id),
    ),
    problemIds: STRIVER_75_IDS.filter((id) => Boolean(CANONICAL_PROBLEM_MAP[id])),
  },
];

export function buildLeetCodeUrl(slug: string): string {
  const clean = slug.trim().replace(/^\/+|\/+$/g, '');
  return `https://leetcode.com/problems/${encodeURIComponent(clean)}/`;
}

export function buildYouTubeSearchUrl(problemTitle: string): string {
  const q = encodeURIComponent(`Striver takeUforward ${problemTitle}`);
  return `https://www.youtube.com/results?search_query=${q}`;
}

export function extractYouTubeIdFromUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.includes('youtu.be')) {
      const id = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : undefined;
    }
    const v = parsed.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const match = parsed.pathname.match(/\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
    return match?.[1];
  } catch {
    return undefined;
  }
}

export function normalizeDifficulty(raw: unknown): DsaDifficulty {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'hard' || s === 'h') return 'Hard';
  if (s === 'medium' || s === 'med' || s === 'm') return 'Medium';
  return 'Easy';
}

function slugifyId(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function parseCsvRow(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

export interface ParsedSheetImportResult {
  sheet: DsaSheetPreset;
  problems: DsaProblem[];
}

export function parseDsaSheetImport(
  rawText: string,
  sheetTitle: string,
  format: 'json' | 'csv',
): { result?: ParsedSheetImportResult; error?: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { error: 'Paste JSON or CSV rows to import a sheet.' };
  }

  const rawRows: Array<Record<string, unknown>> = [];

  if (format === 'json') {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === 'object') {
            rawRows.push(item as Record<string, unknown>);
          }
        }
      } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { problems?: unknown }).problems)) {
        for (const item of (parsed as { problems: unknown[] }).problems) {
          if (item && typeof item === 'object') {
            rawRows.push(item as Record<string, unknown>);
          }
        }
      } else {
        return { error: 'JSON must be an array of problems or an object with a "problems" array.' };
      }
    } catch {
      return { error: 'Invalid JSON syntax. Check brackets and quotes.' };
    }
  } else {
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      return { error: 'CSV needs a header row plus at least one problem row.' };
    }
    const headers = parseCsvRow(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
    for (let i = 1; i < lines.length; i += 1) {
      const cells = parseCsvRow(lines[i]);
      const obj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        obj[h] = cells[idx] ?? '';
      });
      rawRows.push(obj);
    }
  }

  if (rawRows.length === 0) {
    return { error: 'No valid problem rows found in the import.' };
  }

  const moduleMap = new Map<string, DsaModule>();
  const problems: DsaProblem[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < rawRows.length; i += 1) {
    const row = rawRows[i];
    const title = String(row.title ?? row.name ?? row.problem ?? '').trim();
    if (!title) continue;

    const moduleTitle =
      String(row.module ?? row.moduletitle ?? row.topic ?? row.step ?? 'General DSA').trim() ||
      'General DSA';
    const moduleId = `custom-${slugifyId(moduleTitle) || 'general'}`;
    if (!moduleMap.has(moduleId)) {
      moduleMap.set(moduleId, {
        id: moduleId,
        stepNumber: moduleMap.size + 1,
        title: moduleTitle,
        targetCount: 0,
        description: `Imported module: ${moduleTitle}`,
      });
    }

    const rawLc = String(row.leetcodeslug ?? row.leetcodeSlug ?? row.leetcode ?? row.lc ?? '').trim();
    let leetcodeSlug: string | undefined;
    if (rawLc) {
      const lcMatch = rawLc.match(/leetcode\.com\/problems\/([^/?#]+)/i);
      leetcodeSlug = lcMatch ? lcMatch[1] : rawLc.replace(/^\/+|\/+$/g, '');
    }

    const rawYt = String(row.youtubeurl ?? row.youtubeUrl ?? row.youtubeid ?? row.youtubeId ?? row.yt ?? '').trim();
    const youtubeId = extractYouTubeIdFromUrl(rawYt);
    const youtubeUrl = rawYt && !youtubeId && /^https?:\/\//i.test(rawYt) ? rawYt : undefined;

    const rawGfg = String(row.gfgurl ?? row.gfgUrl ?? row.gfg ?? '').trim();
    const gfgUrl = rawGfg && /^https?:\/\//i.test(rawGfg) ? rawGfg : undefined;

    const baseId =
      String(row.id ?? '').trim() ||
      (leetcodeSlug ? slugifyId(leetcodeSlug) : slugifyId(title)) ||
      `custom-problem-${i + 1}`;
    const id = seenIds.has(baseId) ? `${baseId}-${i + 1}` : baseId;
    seenIds.add(id);

    const pattern = String(row.pattern ?? row.tag ?? moduleTitle).trim() || 'Core DSA';

    problems.push({
      id,
      title,
      moduleId,
      difficulty: normalizeDifficulty(row.difficulty ?? row.level),
      pattern,
      leetcodeSlug,
      gfgUrl,
      youtubeId,
      youtubeUrl,
    });
    const mod = moduleMap.get(moduleId);
    if (mod) mod.targetCount += 1;
  }

  if (problems.length === 0) {
    return { error: 'Could not extract any problems with a valid "title" field.' };
  }

  const cleanTitle = sheetTitle.trim() || `Custom DSA Sheet (${problems.length})`;
  const sheetId = `custom-${slugifyId(cleanTitle) || 'sheet'}-${Date.now().toString(36)}`;

  return {
    result: {
      sheet: {
        id: sheetId,
        title: cleanTitle,
        shortTitle: cleanTitle.slice(0, 22),
        subtitle: `Custom imported sheet with ${problems.length} problems across ${moduleMap.size} modules.`,
        badge: 'Custom',
        isCustom: true,
        modules: Array.from(moduleMap.values()),
        problemIds: problems.map((p) => p.id),
      },
      problems,
    },
  };
}

export function buildCppStarterTemplate(problem: DsaProblem): string {
  const lcLine = problem.leetcodeSlug ? `// LeetCode: ${buildLeetCodeUrl(problem.leetcodeSlug)}\n` : '';
  return `// ${problem.title} [${problem.difficulty} · ${problem.pattern}]
${lcLine}// Approach Plan:
// 1. Brute Force:
// 2. Better:
// 3. Optimal (Time / Space):

#include <bits/stdc++.h>
using namespace std;

class Solution {
public:
    void solve() {
        // Write your solution here
    }
};

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    Solution sol;
    sol.solve();
    return 0;
}
`;
}
